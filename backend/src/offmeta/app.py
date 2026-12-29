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
STARTS_PER_MINUTE = 60  # per address: a whole booth queue behind one router stays under it

type World = Literal["lanes", "site", "avenue", "drop", "house"]
PlayerId = Annotated[str, Field(pattern=r"^[a-z0-9-]{8,40}$")]


class Start(BaseModel):
    mode: game.Mode
    world: World
    player: PlayerId
    name: Annotated[str, Field(max_length=40)]


class Pick(BaseModel):
    # the place of the target on the screen, null when the clock ran out; two of them in a duel
    picks: Annotated[
        list[Annotated[int, Field(ge=0, le=12)] | None], Field(min_length=1, max_length=2)
    ]
    ms: Annotated[float, Field(ge=0, le=60_000)] = 60_000
    aim: Annotated[float, Field(ge=0, le=1)] = 0


def _today() -> str:
    return datetime.now().astimezone().date().isoformat()  # TZ sets the day of the booth


def _daily_world(day: str) -> str:
    return bank.ORDER[datetime.fromisoformat(day).toordinal() % len(bank.ORDER)]


def _rank(rating: float) -> dict[str, Any]:
    at = game.rank(rating)
    top = at + 1 == len(game.RANKS)
    return {
        "rating": round(rating),
        "rank": at,
        "floor": game.RANKS[at][1],
        "next": None if top else game.RANKS[at + 1][1],
    }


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
        }
        world = _daily_world(day) if daily else body.world
        row = {"id": run, "player": body.player, "name": name, "mode": body.mode, "world": world}
        with self.store.transaction():
            begun = self.store.daily(body.player, day) if daily else None
            if begun and begun["score"] is not None:
                raise _fail("daily_done")
            if body.mode == "climb":
                self._leave(body.player)
            if begun:  # a reload goes on where the daily stopped, with the same clock
                row = begun
            else:
                self.store.add_run(row | {"day": day, "started": time.time(), "state": state})
        calls = None if body.mode == "survival" else game.step_count(body.mode)
        return {"run": row["id"], "world": world, "calls": calls, "name": name}

    def _leave(self, player: str) -> None:
        """A climb left in the middle counts as it stands: only finishing good ones is no way up."""
        for row in self.store.left_climbs(player):
            if row["state"]["log"]:
                self._finish(row, row["state"], game.step_count("climb"))

    def _open(self, run: str) -> dict[str, Any]:
        row = self.store.run(run)
        if row is None:
            raise _fail("no_run", status.HTTP_404_NOT_FOUND)
        if row["score"] is not None:
            raise _fail("run_over")
        return row

    def next(self, run: str) -> dict[str, Any]:
        with self.store.transaction():
            row = self._open(run)
            state, number = row["state"], len(row["state"]["asked"])
            if state["call"] is None:
                at = game.step(row["mode"], number)
                if at is None:
                    raise _fail("run_over")
                world = bank.worlds()[row["world"]]
                rng = Random(f"{state['seed']}:{number}")
                question, shown = game.draw(world, at, state["asked"], rng)
                state["asked"].append(question.topic)
                state["call"] = {
                    "number": number,
                    "text": question.text,
                    "topic": question.topic,
                    "level": question.level,
                    "seconds": at.seconds,
                    "double": game.is_double(row["mode"], number),
                    "answers": shown,
                    "bait": [a in question.bait for a in shown],
                    "since": time.time(),
                }
                self.store.save_run(run, state)
            hidden = ("bait", "since", "topic")
            return {k: v for k, v in state["call"].items() if k not in hidden} | {
                "spent": time.time() - state["call"]["since"],  # more than zero after a reload
                "total": state["score"],
                "scout": state["scout"],
                "lives": state["lives"],
            }

    def scout(self, run: str) -> dict[str, int]:
        """Once a run: the black sheep sniffs out one bait."""
        with self.store.transaction():
            state = self._open(run)["state"]
            if not state["scout"] or state["call"] is None:
                raise _fail("no_scout")
            state["scout"] = False
            self.store.save_run(run, state)
            return {"bait": state["call"]["bait"].index(True)}

    def _reveal(self, row: dict[str, Any], call: dict[str, Any]) -> list[dict[str, Any]]:
        fame, crowd = (
            bank.worlds()[row["world"]].fame,
            self.store.crowd(row["world"], call["topic"]),
        )
        valid = [a for a, bait in zip(call["answers"], call["bait"], strict=True) if not bait]
        rates = {
            a: game.rate(
                fame[call["topic"], a],
                crowd.get(a, {}).get("picks", 0),
                crowd.get(a, {}).get("shown", 0),
            )
            for a in valid
        }
        points, total = game.worth(rates), sum(rates.values())
        return [
            {
                "answer": a,
                "bait": a not in rates,
                "share": rates.get(a, 0) / total,
                "points": points.get(a, 0),
                "picked": crowd.get(a, {}).get("picks_n", 0),
                "shown": crowd.get(a, {}).get("shown_n", 0),
            }
            for a in call["answers"]
        ]

    def pick(self, run: str, body: Pick) -> dict[str, Any]:
        now = time.time()
        with self.store.transaction():
            row = self._open(run)
            state, call = row["state"], row["state"]["call"]
            if call is None:
                raise _fail("no_call")
            duel = row["mode"] == "duel"
            late = now - call["since"] > call["seconds"] + GRACE
            picks = [None if late else p for p in body.picks[: 2 if duel else 1]]
            if any(p is not None and p >= len(call["answers"]) for p in picks):
                raise _fail("bad_pick", status.HTTP_422_UNPROCESSABLE_CONTENT)

            shown = self._reveal(row, call)
            hits = [None if p is None else shown[p] for p in picks]
            mirror = duel and len(picks) > 1 and picks[0] is not None and picks[0] == picks[1]
            scores = []
            for i, hit in enumerate(hits):
                good = hit is not None and not hit["bait"] and not mirror
                # the clock of the browser counts for the bonus only, and never beats ours
                ms = min(body.ms, call["seconds"] * 1000)
                hand = game.flick(body.aim, ms, call["seconds"]) if good and not duel else 0
                points = (hit["points"] + hand) * (1 + call["double"]) if good and hit else 0
                state["score"][i] += points
                scores.append({"points": points, "flick": hand})

            answered = [h["answer"] for h in hits if h and not h["bait"]]
            valid = [s["answer"] for s in shown if not s["bait"]]
            if answered:  # a missed call says nothing about what the crowd thinks
                self.store.showed(row["world"], call["topic"], valid, answered, now)

            first, top = hits[0], max(s["share"] for s in shown)
            herd = first is not None and first["share"] == top
            bad = first is None or first["bait"] or (row["mode"] == "survival" and herd)
            state["lives"] -= bad and row["mode"] == "survival"
            state["log"].append(
                {
                    "answer": first and first["answer"],
                    "text": call["text"],
                    "bait": bool(first and first["bait"]),
                    "share": first["share"] if first and not first["bait"] else None,
                    "worth": first["points"] if first else 0,
                    "ms": body.ms if first else None,
                    "aim": body.aim if first else None,
                    "points": scores[0]["points"],
                    "sides": [
                        {"answer": h and h["answer"], "points": s["points"]}
                        for h, s in zip(hits, scores, strict=True)
                    ],
                }
            )
            state["call"] = None
            over = state["lives"] <= 0 or game.step(row["mode"], len(state["asked"])) is None
            out = {
                "number": call["number"],
                "answers": shown,
                "picks": picks,
                "scores": scores,
                "mirror": mirror,
                "herd": herd,
                "total": state["score"][: len(picks)],
                "lives": state["lives"] if row["mode"] == "survival" else None,
                "result": self._finish(row, state, len(state["log"])) if over else None,
            }
            if not over:
                self.store.save_run(run, state)
            return out

    def _finish(self, row: dict[str, Any], state: dict[str, Any], calls: int) -> dict[str, Any]:
        mode, score, log = row["mode"], state["score"][0], state["log"]
        player = self.store.player(row["player"])
        before = after = player["rating"]
        games = player["games"]
        share = score / game.perfect(mode, calls)
        if mode in ("climb", "daily"):
            after = game.new_rating(before, games, share)
            games += 1
        if mode != "duel":
            self.store.save_player(row["player"], row["name"], after, games)
        self.store.save_run(row["id"], state, score, after)
        place, runs = self.store.place(mode, row["day"], score)

        hits = [x for x in log if x["share"] is not None]
        fired = [x for x in log if x["ms"] is not None]
        rarest = min(hits, key=lambda x: x["share"], default=None)
        return {
            "score": state["score"][: 2 if mode == "duel" else 1],
            "share": share,
            "lives": state["lives"],
            "place": place,
            "runs": runs,
            "before": _rank(before),
            "after": _rank(after),
            "games": games,
            "read": sum(x["worth"] for x in hits) / (len(log) * game.TOP),
            "aim": sum(x["aim"] for x in fired) / len(fired) if fired else 0,
            "ms": round(sum(x["ms"] for x in fired) / len(fired)) if fired else None,
            "dodged": sum(not x["bait"] for x in log),
            "rarest": rarest and {k: rarest[k] for k in ("answer", "share", "text")},
            "log": log,
        }

    def movers(self, world: str | None) -> dict[str, list[dict[str, Any]]]:
        """What the players moved: picked more (worth less now) or less than our starting guess."""
        rows = []
        for r in self.store.busiest(world, LOOKS):
            fame = bank.worlds()[r["world"]].fame.get((r["topic"], r["answer"]))
            if fame is not None:  # an answer taken out of the bank keeps its old row
                now, was = game.rate(fame, r["picks"], r["shown"]), game.guess(fame)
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
        about = ("id", "name", "genre", "blurb")
        return {
            "worlds": [
                {k: getattr(w, k) for k in about} | {"questions": len(w.questions)}
                for w in bank.worlds().values()
            ],
            "daily": {"day": day, "world": _daily_world(day)},
            "ranks": [{"name": name, "floor": floor} for name, floor in game.RANKS],
        }

    @app.get("/api/name")
    def name() -> dict[str, str]:
        return {"name": names.suggest(Random())}

    @app.get("/api/players/{player}")
    def player(player: PlayerId) -> dict[str, Any]:
        found = play.store.player(player)
        daily = play.store.daily(player, _today())
        done = daily is not None and daily["score"] is not None
        return {"games": found["games"], "daily_done": done} | _rank(found["rating"])

    @app.post("/api/runs", status_code=status.HTTP_201_CREATED)
    def start(body: Start, request: Request) -> dict[str, Any]:
        limit.check(request)
        return play.start(body)

    @app.post("/api/runs/{run}/next")
    def next_call(run: str) -> dict[str, Any]:
        return play.next(run)

    @app.post("/api/runs/{run}/scout")
    def scout(run: str) -> dict[str, int]:
        return play.scout(run)

    @app.post("/api/runs/{run}/pick")
    def pick(run: str, body: Pick) -> dict[str, Any]:
        return play.pick(run, body)

    @app.get("/api/board")
    def board(
        mode: Literal["climb", "daily", "survival"] = "climb",
        world: World | None = None,
        days: Literal["today", "all"] = "today",
    ) -> dict[str, Any]:
        rows = play.store.board(mode, world, _today() if days == "today" else None, 10)
        for row in rows:
            row["rank"] = game.rank(row.pop("rating"))
        return {
            "rows": rows,
            "latest": play.store.latest(),
            "totals": play.store.totals(),
        } | play.movers(world)

    app.add_middleware(GZipMiddleware, minimum_size=2048)
    if web:
        app.mount("/", _Pages(directory=web, html=True), name="web")
    return app
