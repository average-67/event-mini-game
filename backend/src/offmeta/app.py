import os
import time
from collections import Counter
from datetime import datetime
from pathlib import Path, PurePath
from random import Random
from typing import Annotated, Any, Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as StarletteError
from starlette.types import Scope

from offmeta import bank, game, names
from offmeta.store import Store

GRACE = 4  # seconds a pick may arrive after the clock, for a slow network
LOOKS = 6  # an answer needs this many showings before it can be a mover
MOVERS = 5
COMMON, RARE = 2, 3  # answers a typed call shows besides the player's own
TYPED = " (typed)"  # typing finds other answers than choosing, so it has its own crowd
STARTS_PER_MINUTE = 60  # per address: a whole booth queue behind one router stays under it

type World = Literal["lanes", "site", "avenue", "drop", "house"]
PlayerId = Annotated[str, Field(pattern=r"^[a-z0-9-]{8,40}$")]


class Start(BaseModel):
    mode: game.Mode
    world: World
    player: PlayerId
    name: Annotated[str, Field(max_length=40)]


class Scout(BaseModel):
    number: Annotated[
        int, Field(ge=0, le=99)
    ]  # the call it is for: a late one must not hit the next


class Pick(Scout):
    # places of targets on the screen, in the order they were shot; null for no shot. In a duel the
    # first is the left player's and the second the right one's; the left one starts as the sheep
    picks: Annotated[
        list[Annotated[int, Field(ge=0, le=12)] | None], Field(min_length=1, max_length=6)
    ]
    ms: Annotated[float, Field(ge=0, le=60_000)] = 60_000
    aim: Annotated[float, Field(ge=0, le=1)] = 0


class Typed(Scout):
    text: Annotated[str, Field(min_length=1, max_length=40)]
    have: Annotated[int, Field(ge=0, le=9)]  # words the browser knows to be right


def _today() -> str:
    return datetime.now().astimezone().date().isoformat()  # TZ sets the day of the booth


def _daily_world(day: str) -> str:
    return bank.ORDER[datetime.fromisoformat(day).toordinal() % len(bank.ORDER)]


def _fail(code: str, http: int = status.HTTP_409_CONFLICT) -> HTTPException:
    return HTTPException(http, code)


class Play:
    """A run from its first call to its result. The server holds the answers and keeps the score, so
    a browser cannot send a score of its own."""

    def __init__(self, store: Store) -> None:
        self.store = store

    def start(self, body: Start) -> dict[str, Any]:
        name = names.clean(body.name)
        if name is None:
            raise _fail("bad_name", status.HTTP_422_UNPROCESSABLE_CONTENT)
        day, run = _today(), uuid4().hex
        daily = body.mode == "daily"
        state = {
            "seed": f"daily-{day}" if daily else run,
            "asked": [],
            "score": [0, 0],
            "lives": game.LIVES,
            "scout": body.mode != "duel",
            "call": None,
            "log": [],
            "last": None,
        }
        world = _daily_world(day) if daily else body.world
        row = {"id": run, "player": body.player, "name": name, "mode": body.mode, "world": world}
        with self.store.transaction():
            begun = self.store.daily(body.player, day) if daily else None
            if begun and begun["score"] is not None:
                raise _fail("daily_done")
            if body.mode in game.RATED:
                self._leave(body.player, day)
            if begun:  # a reload goes on where the daily stopped, with the same clock
                row = begun
            else:
                self.store.add_run(row | {"day": day, "started": time.time(), "state": state})
        calls = None if body.mode == "survival" else len(game.STEPS[body.mode])
        return {"run": row["id"], "world": world, "calls": calls, "name": name}

    def _leave(self, player: str, day: str) -> None:
        """A rated run left in the middle counts as it stands: only finishing good ones is no way
        up."""
        for row in self.store.left(player, day):
            if row["state"]["log"]:
                self._finish(row, row["state"], len(game.STEPS[row["mode"]]))
            else:
                self.store.drop_run(row["id"])  # or it could be played later and left for free

    def _open(self, run: str) -> dict[str, Any]:
        row = self.store.run(run)
        if row is None:
            raise _fail("no_run", status.HTTP_404_NOT_FOUND)
        if row["score"] is not None:
            raise _fail("run_over")
        return row

    def _asked(self, run: str, number: int) -> dict[str, Any]:
        row = self._open(run)
        call = row["state"]["call"]
        if call is None or call["number"] != number:
            raise _fail("no_call")
        return row

    def next(self, run: str) -> dict[str, Any]:
        with self.store.transaction():
            row = self._open(run)
            state, number = row["state"], len(row["state"]["asked"])
            if state["call"] is None:
                at = game.step(row["mode"], number)
                if at is None:
                    raise _fail("run_over")
                rng = Random(f"{state['seed']}:{number}")
                state["call"] = self._ask(row, at, state["asked"], rng) | {
                    "number": number,
                    "kind": at.kind,
                    "seconds": at.seconds,
                    "need": at.need,
                    "line": at.line,
                    "double": game.is_double(row["mode"], number),
                    "found": [],
                    "since": time.time(),
                }
                state["asked"].append(state["call"]["topic"])
                self.store.save_run(run, state)
            call = state["call"]
            hidden = ("bait", "since", "topic", "valid")
            return {k: v for k, v in call.items() if k not in hidden} | {
                "fits": len(call["valid"]),
                "names": self._puzzle(row["world"], call).names if call["kind"] == "secret" else [],
                "clues": [self._clues(row["world"], call, word) for word in call["found"]],
                "spent": time.time() - call["since"],  # more than zero after a reload
                "health": self._health(row["mode"], state),
                "total": state["score"],
                "scout": state["scout"],
                "lives": state["lives"],
            }

    def _health(self, mode: game.Mode, state: dict[str, Any]) -> int:
        """0 to 100: the lives left in a chase, elsewhere what the run can still be worth. A weak
        answer hurts, and nothing heals."""
        if mode == "survival":
            return round(100 * state["lives"] / game.LIVES)
        lost = sum(1 - x["worth"] / game.TOP for x in state["log"])
        return round(100 * (1 - lost / len(game.STEPS[mode])))

    def _ask(
        self, row: dict[str, Any], at: game.Step, asked: list[str], rng: Random
    ) -> dict[str, Any]:
        world = bank.worlds()[row["world"]]
        if at.kind == "take":
            take = rng.choice([t for t in world.takes if t.ask not in asked])
            sides = [take.a, take.b]
            return {
                "text": take.ask,
                "topic": take.ask,
                "level": 1,
                "rank": None,
                "answers": sides,
                "bait": [False, False],
                "valid": sides,
            }
        if at.kind == "secret":
            puzzle, secret = game.hide_one(world, at, asked, rng)
            return {
                "text": puzzle.topic[0].upper() + puzzle.topic[1:],
                "topic": puzzle.topic,
                "rank": round((at.level - 1) / game.LEVELS * len(world.ladder.ranks)),
                "level": at.level,
                "answers": [],
                "bait": [],
                "valid": [secret],
            }
        question, shown = game.draw(world, at, asked, rng)
        return {
            "text": question.text,
            "topic": question.topic,
            "level": question.level,  # how fast the targets move
            "rank": int(question.hard * len(world.ladder.ranks)),
            "answers": shown,
            "bait": [a in question.bait for a in shown],
            "valid": question.typed
            if at.kind == "type"
            else [a for a in shown if a in question.valid],
        }

    def scout(self, run: str, body: Scout) -> dict[str, int]:
        """Once a run: the black sheep sniffs out one bait."""
        with self.store.transaction():
            state = self._asked(run, body.number)["state"]
            if not state["scout"] or state["call"]["kind"] != "shoot":
                raise _fail("no_scout")
            state["scout"] = False
            self.store.save_run(run, state)
            return {"bait": state["call"]["bait"].index(True)}

    def type(self, run: str, body: Typed) -> dict[str, Any]:
        """One typed answer. A miss costs only the time it took."""
        now = time.time()
        with self.store.transaction():
            row = self._asked(run, body.number)
            state, call = row["state"], row["state"]["call"]
            secret = call["kind"] == "secret"
            if call["kind"] != "type" and not secret:
                raise _fail("no_call")
            if now - call["since"] > call["seconds"] + GRACE:
                raise _fail("too_late")
            word = bank.match(row["world"], call["topic"], body.text, call["valid"])
            if word and word in call["found"][body.have :]:  # sent again: the first answer got lost
                return self._found(row["world"], call, word)
            if self._closed(call):
                raise _fail("no_call")
            if word is None:
                self.store.wish(row["world"], call["topic"], body.text.strip().lower())
                return {"miss": "unknown"}
            if word in call["found"]:
                return {"miss": "taken"}
            if word not in call["valid"] and not secret:
                return {"miss": "wrong"}
            call["found"].append(word)
            self.store.save_run(run, state)
            return self._found(row["world"], call, word)

    def _closed(self, call: dict[str, Any]) -> bool:
        """Nothing more to type: enough answers, or the secret is out."""
        out = call["kind"] == "secret" and call["valid"][0] in call["found"]
        return out or len(call["found"]) >= call["need"]

    def _found(self, world: str, call: dict[str, Any], word: str) -> dict[str, Any]:
        secret = call["kind"] == "secret"
        points = None if secret else game.worth(self._rates(world, call)[0])[word]
        clues = self._clues(world, call, word)
        return {"answer": word, "points": points, "clues": clues, "done": self._closed(call)}

    def _puzzle(self, world: str, call: dict[str, Any]) -> bank.Puzzle:
        return next(p for p in bank.worlds()[world].puzzles if p.topic == call["topic"])

    def _clues(self, world: str, call: dict[str, Any], word: str) -> list[dict[str, Any]]:
        """What a guess says about the secret. Nothing in any other call."""
        if call["kind"] != "secret":
            return []
        found = self._puzzle(world, call).clues(word, call["valid"][0])
        return [{"words": words, "shared": shared} for words, shared in found]

    def _rates(
        self, world: str, call: dict[str, Any]
    ) -> tuple[dict[str, float], dict[str, dict[str, Any]]]:
        """How often each right answer of the call is picked, and the counts behind it."""
        topic, about = call["topic"], bank.worlds()[world]
        crowd = self.store.crowd(world, topic + TYPED * (call["kind"] == "type"))
        none = {"picks": 0, "shown": 0, "picks_n": 0, "shown_n": 0}
        seen = {a: crowd.get(a, none) for a in call["valid"]}
        if call["kind"] == "take":
            lean = next(t.lean for t in about.takes if t.ask == topic) / 100
            guesses = dict(zip(call["valid"], (lean, 1 - lean), strict=True))
        else:
            guesses = {a: game.guess(about.fame[topic][a]) for a in call["valid"]}
        return {
            a: game.rate(g, seen[a]["picks"], seen[a]["shown"]) for a, g in guesses.items()
        }, seen

    def _reveal(self, world: str, call: dict[str, Any]) -> list[dict[str, Any]]:
        if call["kind"] == "secret":  # nobody picks here: only the answer is shown
            one = {"answer": call["valid"][0], "bait": False, "share": 1, "points": 0}
            return [one | {"picked": 0, "shown": 0}]
        rates, seen = self._rates(world, call)
        total = sum(rates.values())
        shares = {a: r / total for a, r in rates.items()}
        points = (
            {a: round(100 * (1 - s)) * 10 for a, s in shares.items()}
            if call["kind"] == "take"
            else game.worth(rates)
        )
        answers = call["answers"]
        if call["kind"] == "type":  # the player's own, what all say and what nobody thought of
            others = sorted((a for a in rates if a not in call["found"]), key=lambda a: -rates[a])
            answers = call["found"] + others[:COMMON] + others[COMMON:][-RARE:]
        return [
            {
                "answer": a,
                "bait": a not in rates,
                "share": shares.get(a, 0),
                "points": points.get(a, 0),
                "picked": seen[a]["picks_n"] if a in seen else 0,
                "shown": seen[a]["shown_n"] if a in seen else 0,
            }
            for a in answers
        ]

    def _base(self, world: str, call: dict[str, Any], hits: list[dict[str, Any]]) -> int:
        """What the answers of one player are worth, 0 to 1,000."""
        match call["kind"]:
            case "secret":
                return game.found(len(call["found"])) if hits else 0
            case "hunt":
                return round(game.TOP * sum(h["bait"] for h in hits) / call["need"])
            case "hide":
                return game.hidden(self._rates(world, call)[0], [h["answer"] for h in hits])
            case _:
                return round(sum(h["points"] for h in hits) / call["need"])

    def _shots(
        self, call: dict[str, Any], body: Pick, *, late: bool, duel: bool
    ) -> list[int | None]:
        if call["kind"] == "type":  # the words came one by one; this only closes the call
            return list(range(len(call["found"]))) or [None]
        if call["kind"] == "secret":
            return [0 if call["valid"][0] in call["found"] else None]
        picks = [None if late else p for p in body.picks[: 2 if duel else call["need"]]]
        picks += [None] * (2 * duel - len(picks))
        fired = [p for p in picks if p is not None]
        twice = not duel and len(set(fired)) < len(fired)
        if twice or any(p >= len(call["answers"]) for p in fired):
            raise _fail("bad_pick", status.HTTP_422_UNPROCESSABLE_CONTENT)
        return picks

    def pick(self, run: str, body: Pick) -> dict[str, Any]:
        now = time.time()
        with self.store.transaction():
            before = self.store.run(run)
            last = before and before["state"].get("last")
            if last and last["number"] == body.number:  # sent again: the first answer got lost
                return last
            row = self._asked(run, body.number)
            state, call = row["state"], row["state"]["call"]
            kind, world, duel = call["kind"], row["world"], row["mode"] == "duel"
            late = now - call["since"] > call["seconds"] + GRACE
            picks = self._shots(call, body, late=late, duel=duel)
            shown = self._reveal(world, call)
            hits = [None if p is None else shown[p] for p in picks]
            sides = [[h] if h else [] for h in hits] if duel else [[h for h in hits if h]]
            sheep = call["number"] % 2 if duel else 0
            # in a duel the wolf wins what the sheep picked if it guessed the same answer
            caught = duel and picks[0] is not None and picks[0] == picks[1]
            # the clock of the browser counts for the bonus, as far as ours allows: the grace covers
            # the time to read the question and the network
            ms = max(body.ms, (now - call["since"] - GRACE) * 1000)
            ms = min(ms, call["seconds"] * 1000)
            left = 1 - ms / (call["seconds"] * 1000)
            scores = []
            for i, side in enumerate(sides):
                base = self._base(world, call, side)
                if duel and (i == sheep) == caught:
                    base = 0
                # hands pay in full for a right shot, elsewhere as far as the answers were right
                hand = game.flick(
                    left if kind in ("type", "secret") else body.aim, ms, call["seconds"]
                )
                hand = round(hand * (base > 0 if kind == "shoot" else base / game.TOP) / 10) * 10
                hand = 0 if duel else hand
                points = (base + hand) * (1 + call["double"])
                state["score"][i] += points
                scores.append({"points": points, "flick": hand, "base": base})

            picked = sides[sheep] if duel else [h for h in hits if h]  # a wolf only guesses
            answered = [h["answer"] for h in picked if not h["bait"]]
            if answered and kind in ("shoot", "take", "type"):
                # a miss says nothing about what the crowd thinks, nor does looking for wolves
                topic = call["topic"] + TYPED * (kind == "type")
                self.store.showed(world, topic, call["valid"], answered, now)

            first, base = hits[0], scores[0]["base"]
            herd = bool(first) and kind in ("shoot", "take")
            herd = herd and first["share"] == max(s["share"] for s in shown)
            state["lives"] -= base < call["line"]
            good = [h for h in hits if h and not h["bait"]] if kind in ("shoot", "type") else []
            rarest = min(good, key=lambda h: h["share"], default=None)
            state["log"].append(
                {
                    "kind": kind,
                    "answer": ", ".join(h["answer"] for h in hits if h) or None,
                    "text": call["text"],
                    "bait": kind == "shoot" and bool(first) and first["bait"],
                    "share": good[0]["share"] if len(good) == 1 else None,
                    "rarest": rarest
                    and {k: rarest[k] for k in ("answer", "share")} | {"text": call["text"]},
                    "worth": base,
                    "ms": ms if first else None,
                    "aim": body.aim if first and kind in ("shoot", "hunt") else None,
                    "points": scores[0]["points"],
                    "sides": [
                        {"answer": side[0]["answer"] if side else None, "points": s["points"]}
                        for side, s in zip(sides, scores, strict=True)
                    ],
                }
            )
            state["call"] = None
            over = state["lives"] <= 0 or game.step(row["mode"], len(state["asked"])) is None
            out = {
                "number": call["number"],
                "kind": kind,
                "need": call["need"],
                "line": call["line"],
                "answers": shown,
                "picks": picks,
                "scores": scores,
                "caught": caught,
                "herd": herd,
                "health": self._health(row["mode"], state),
                "total": state["score"][: len(sides)],
                "lives": state["lives"] if row["mode"] == "survival" else None,
                "result": self._finish(row, state, len(state["log"])) if over else None,
            }
            state["last"] = out
            self.store.save_run(run, state)
            return out

    def _finish(self, row: dict[str, Any], state: dict[str, Any], calls: int) -> dict[str, Any]:
        mode, score, log = row["mode"], state["score"][0], state["log"]
        before, games = self.store.standing(row["player"], row["world"])
        after, ladder = before, bank.worlds()[row["world"]].ladder
        share = score / game.perfect(mode, calls)
        if mode in game.RATED:
            after = game.new_rating(before, games, share)
            games += 1
            self.store.save_standing(row["player"], row["world"], after, games)
        self.store.save_run(row["id"], state, score, after)
        place, runs = self.store.place(mode, row["day"], score)

        times = [x["ms"] for x in log if x["ms"] is not None]
        aims = [x["aim"] for x in log if x["aim"] is not None]
        rare = [x["rarest"] for x in log if x["rarest"]]
        return {
            "score": state["score"][: 2 if mode == "duel" else 1],
            "share": share,
            "lives": state["lives"],
            "place": place,
            "runs": runs,
            "before": ladder.standing(before),
            "after": ladder.standing(after),
            "games": games,
            "rated": mode in game.RATED,
            "read": sum(x["worth"] for x in log) / (len(log) * game.TOP),
            "aim": sum(aims) / len(aims) if aims else None,
            "ms": round(sum(times) / len(times)) if times else None,
            "paid": sum(x["worth"] > 0 for x in log),
            "rarest": min(rare, key=lambda x: x["share"], default=None),
            "log": log,
        }

    def movers(self, world: str | None) -> dict[str, list[dict[str, Any]]]:
        """What the players moved: picked more (worth less now) or less than our starting guess."""
        rows = []
        for r in self.store.busiest(world, LOOKS):
            fame = bank.worlds()[r["world"]].fame.get(r["topic"], {}).get(r["answer"])
            if fame is not None:  # an answer taken out of the bank keeps its old row
                was = game.guess(fame)
                now = game.rate(was, r["picks"], r["shown"])
                keys = ("world", "topic", "answer", "picks_n", "shown_n")
                rows.append({k: r[k] for k in keys} | {"moved": now - was})
        rows.sort(key=lambda r: r["moved"])
        return {
            "nerfed": [r for r in reversed(rows) if r["moved"] > 0][:MOVERS],
            "buffed": [r for r in rows if r["moved"] < 0][:MOVERS],
        }


class _Pages(StaticFiles):
    """The built app: a path such as /board is a page of the app and gets index.html; unknown /api
    paths and missing files stay 404."""

    async def get_response(self, path: str, scope: Scope) -> Response:
        try:
            response = await super().get_response(path, scope)
        except StarletteError as e:
            page = path.rsplit("/", 1)[-1]
            if e.status_code != status.HTTP_404_NOT_FOUND or path.startswith("api") or "." in page:
                raise
            return await super().get_response("index.html", scope)
        if PurePath(path).parts[:1] == ("assets",):  # the build puts a hash in these names
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response


class Limit:
    """Starts per minute per address. The proxy's header is read only when it is named in settings:
    a client can write any other one itself."""

    def __init__(self) -> None:
        self.header = os.environ.get("OFFMETA_CLIENT_IP_HEADER", "")
        self.minute, self.seen = 0, Counter()

    def check(self, request: Request) -> None:
        minute = int(time.time() // 60)
        if minute != self.minute:
            self.minute, self.seen = minute, Counter()
        named = request.headers.get(self.header, "") if self.header else ""
        client = named or (request.client.host if request.client else "")
        self.seen[client] += 1
        if self.seen[client] > STARTS_PER_MINUTE:
            raise _fail("slow_down", status.HTTP_429_TOO_MANY_REQUESTS)


def create_app(db: Path | str, web: Path | None = None) -> FastAPI:
    app = FastAPI(title="Offmeta", version="0.1.0")
    play, limit = Play(Store(db)), Limit()
    app.state.play = play
    bank.worlds()  # built once at the start, not in the first player's run

    @app.exception_handler(RequestValidationError)
    def bad_request(_: Request, __: RequestValidationError) -> JSONResponse:
        # the default answer repeats the input, and NaN has no place in JSON
        return JSONResponse({"detail": "bad_request"}, status.HTTP_422_UNPROCESSABLE_CONTENT)

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/api/worlds")
    def worlds() -> dict[str, Any]:
        day = _today()
        return {
            "worlds": [
                {
                    "id": w.id,
                    "name": w.name,
                    "blurb": w.blurb,
                    "questions": len(w.questions),
                    "ranks": w.ladder.ranks,
                    "unit": w.ladder.unit,
                    "unranked": w.ladder.unranked,
                }
                for w in bank.worlds().values()
            ],
            "daily": {"day": day, "world": _daily_world(day)},
        }

    @app.get("/api/name")
    def name() -> dict[str, str]:
        return {"name": names.suggest(Random())}

    @app.get("/api/players/{player}")
    def player(player: PlayerId) -> dict[str, Any]:
        standings = {}
        for w in bank.worlds().values():
            rating, games = play.store.standing(player, w.id)
            standings[w.id] = w.ladder.standing(rating) | {"games": games}
        daily = play.store.daily(player, _today())
        done = daily is not None and daily["score"] is not None
        return {"daily_done": done, "worlds": standings}

    @app.post("/api/runs", status_code=status.HTTP_201_CREATED)
    def start(body: Start, request: Request) -> dict[str, Any]:
        limit.check(request)
        return play.start(body)

    @app.post("/api/runs/{run}/next")
    def next_call(run: str) -> dict[str, Any]:
        return play.next(run)

    @app.post("/api/runs/{run}/scout")
    def scout(run: str, body: Scout) -> dict[str, int]:
        return play.scout(run, body)

    @app.post("/api/runs/{run}/type")
    def typed(run: str, body: Typed) -> dict[str, Any]:
        return play.type(run, body)

    @app.post("/api/runs/{run}/pick")
    def pick(run: str, body: Pick) -> dict[str, Any]:
        return play.pick(run, body)

    @app.get("/api/board")
    def board(
        mode: Literal[
            "mix", "daily", "type", "climb", "secret", "hunt", "hide", "survival"
        ] = "mix",
        world: World | None = None,
        days: Literal["today", "all"] = "today",
    ) -> dict[str, Any]:
        rows = play.store.board(mode, world, _today() if days == "today" else None, 10)
        for row in rows:
            at = bank.worlds()[row["world"]].ladder.standing(row.pop("rating"))
            row |= {"rank": at["rank"], "rank_name": at["name"]}
        return {
            "rows": rows,
            "latest": play.store.latest(),
            "totals": play.store.totals(),
        } | play.movers(world)

    app.add_middleware(GZipMiddleware, minimum_size=2048)
    if web:
        app.mount("/", _Pages(directory=web, html=True), name="web")
    return app
