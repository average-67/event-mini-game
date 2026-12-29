import base64
import sqlite3
from collections.abc import Callable, Sequence
from dataclasses import replace
from random import Random
from typing import TYPE_CHECKING, cast

import pytest
from fastapi.testclient import TestClient

from offmeta import app as app_module
from offmeta import bank, facts, game, looks, names
from offmeta.app import create_app
from offmeta.ladder import Ladder

if TYPE_CHECKING:
    from pathlib import Path

    from fastapi import FastAPI
    from httpx2 import Response

    from offmeta.store import Store

type Truth = list[tuple[str, bool]]
type Choice = Callable[[Truth], Sequence[int | None]]

PLAYER = "test-player-1"


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app(":memory:"))


def store_of(client: TestClient) -> Store:
    return cast("FastAPI", client.app).state.play.store


def call_of(client: TestClient, run: str) -> dict:
    row = store_of(client).run(run)
    assert row is not None
    return row["state"]["call"]


def post(client: TestClient, run: str, action: str, **body: object) -> Response:
    """What the browser sends for the call it shows."""
    row = store_of(client).run(run)
    assert row is not None
    found = (row["state"]["call"] or {}).get("found", [])
    body = {"number": len(row["state"]["asked"]) - 1, "have": len(found)} | body
    return client.post(f"/api/runs/{run}/{action}", json=body)


def start(client: TestClient, mode: str = "climb", player: str = PLAYER) -> dict:
    body = {"mode": mode, "world": "lanes", "player": player, "name": "Woolly Ram"}
    response = client.post("/api/runs", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def start_skills(client: TestClient, world: str = "lanes") -> dict:
    response = client.post(
        "/api/runs",
        json={"mode": "skills", "world": world, "player": PLAYER, "name": "Woolly Ram"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def play(client: TestClient, run: str, choose: Choice, *, aim: float = 1, ms: float = 0) -> dict:
    """Play to the end; `choose` gets the answers with their hidden truth."""
    while True:
        assert client.post(f"/api/runs/{run}/next").status_code == 200
        state = call_of(client, run)
        truth = list(zip(state["answers"], state["bait"], strict=True))
        body = {"picks": choose(truth), "ms": ms, "aim": aim}
        out = post(client, run, "pick", **body).json()
        if out["result"]:
            return out


def first(*, bait: bool) -> Choice:
    return lambda truth: [next(i for i, (_, b) in enumerate(truth) if b is bait)]


def test_every_world_has_about_a_thousand_questions_from_easy_to_hard() -> None:
    for world in bank.worlds().values():
        assert len(world.questions) > 950
        assert len({q.text for q in world.questions}) == len(world.questions)
        assert set(bank.shelves(world.id)) >= {1, 3, 4, 5, bank.LEVELS}  # level 2 needs parts


def test_no_answer_is_right_and_bait_at_once() -> None:
    for world in bank.worlds().values():
        for q in world.questions:
            assert not set(q.valid) & set(q.bait), q.text
            assert len(set(q.valid)) == len(q.valid), q.text


@pytest.mark.parametrize("level", range(1, 6))
def test_shades_have_one_real_and_adjacent_colours(level: int) -> None:
    worth = looks.shades("#e0413f", level, Random(level))
    values = list(worth.values())
    assert len(worth) == 5
    assert len(set(worth)) == 5
    assert worth["#e0413f"] == 1000
    assert values.count(1000) == 1
    assert values.count(400) in ((1, 2) if level >= looks.CLOSE else (0,))
    assert values.count(0) + values.count(400) == 4


def test_eye_mode_uses_seven_unique_looks_in_both_worlds(client: TestClient) -> None:
    listed = {world["id"]: world["looks"] for world in client.get("/api/worlds").json()["worlds"]}
    for world in bank.worlds().values():
        assert listed[world.id] == len(world.looks)
        response = client.post(
            "/api/runs",
            json={"mode": "eye", "world": world.id, "player": PLAYER, "name": "Woolly Ram"},
        )
        assert response.status_code == 201
        run = response.json()["run"]
        seen = set()
        for _ in game.EYE:
            call = client.post(f"/api/runs/{run}/next").json()
            state = call_of(client, run)
            row = store_of(client).run(run)
            assert row is not None
            index = row["state"]["look"]
            assert index not in seen
            assert call["kind"] == world.looks[index].kind
            seen.add(index)
            correct = state["valid"][0]
            post(client, run, "pick", picks=[call["answers"].index(correct)], ms=0, aim=1)
        assert len(seen) == len(game.EYE)


def test_skills_run_finishes_and_places_on_its_board(tmp_path: Path) -> None:
    db_path = tmp_path / "skills.sqlite"
    client = TestClient(create_app(db_path))
    started = start_skills(client)
    assert started["calls"] == 10
    assert "glance" not in start(client)
    assert game.perfect("skills") == 10 * game.TOP
    assert not any(game.is_double("skills", number) for number in range(10))
    run = started["run"]
    assert client.post(f"/api/runs/{run}/next").json() == {"detail": "no_call"}

    scores = [index / 10 for index in range(10)]
    too_fast = client.post(f"/api/runs/{run}/skills", json={"scores": scores})
    assert too_fast.json() == {"detail": "too_fast"}
    with sqlite3.connect(db_path) as db:
        db.execute("UPDATE run SET started = ? WHERE id = ?", (app_module.time.time() - 15, run))
    response = client.post(f"/api/runs/{run}/skills", json={"scores": scores})
    assert response.status_code == 200, response.text
    result = response.json()
    points = [round(game.TOP * score) for score in scores]
    score = sum(points)
    assert result["score"] == score
    assert result["share"] == score / game.perfect("skills")
    assert result["place"] == result["runs"] == 1
    assert result["rank"] == bank.worlds()["lanes"].ladder.standing(
        game.rating(score / game.perfect("skills"))
    )
    assert result["log"] == [
        {
            "kind": "drill",
            "answer": None,
            "text": str(number),
            "bait": False,
            "share": None,
            "rarest": None,
            "worth": worth,
            "ms": None,
            "aim": None,
            "points": worth,
        }
        for number, worth in enumerate(points)
    ]
    assert client.post(f"/api/runs/{run}/next").json() == {"detail": "no_call"}
    assert client.post(f"/api/runs/{run}/skills", json={"scores": scores}).json() == {
        "detail": "run_over"
    }
    board = client.get("/api/board?mode=skills").json()
    assert board["rows"][0]["score"] == score
    assert board["totals"]["runs"] == 1


def test_skills_rejects_bad_scores_and_other_modes(client: TestClient) -> None:
    run = start_skills(client)["run"]
    assert client.post(f"/api/runs/{run}/skills", json={"scores": [0] * 9}).status_code == 422
    assert (
        client.post(f"/api/runs/{run}/skills", json={"scores": [0] * 9 + [1.5]}).status_code == 422
    )
    other = start(client)["run"]
    assert client.post(f"/api/runs/{other}/skills", json={"scores": [0] * 10}).json() == {
        "detail": "no_call"
    }


def test_skills_glance_has_three_distinct_questions_in_both_worlds(client: TestClient) -> None:
    for world in bank.worlds().values():
        glance = start_skills(client, world.id)["glance"]
        assert len(glance) == 3
        seen = set()
        for question in glance:
            assert question["text"] == "What is this?"
            assert question["picture"].startswith("data:image/svg+xml;base64,")
            assert len(question["names"]) == len(set(question["names"])) == 4
            correct = question["names"][question["right"]]
            look = next(look for look in world.looks if look.name == correct)
            assert correct not in seen
            seen.add(correct)
            picture = base64.b64decode(question["picture"].split(",", 1)[1])
            assert look.colour.encode() in picture


def test_glance_uses_other_names_and_closed_file_pictures(tmp_path: Path) -> None:
    names = ("one", "two", "three", "four")
    entries = [
        looks.Look(name, others=tuple(other for other in names if other != name), file=name)
        for name in names
    ]
    folder = tmp_path / "looks"
    folder.mkdir()
    for look in entries:
        (folder / f"{look.file}-1.webp").write_bytes(look.name.encode())

    questions = looks.glance(entries, tmp_path, Random(1))
    assert len(questions) == 3
    for question in questions:
        correct = question["names"][question["right"]]
        target = next(look for look in entries if look.name == correct)
        assert question["text"] == target.text
        assert len(set(question["names"])) == 4
        assert question["picture"].startswith("data:image/webp;base64,")
        assert base64.b64decode(question["picture"].split(",", 1)[1]) == correct.encode()


def test_skills_start_without_four_looks_has_no_glance(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    worlds = bank.worlds()
    monkeypatch.setattr(
        bank, "worlds", lambda: worlds | {"lanes": replace(worlds["lanes"], looks=())}
    )
    response = client.post(
        "/api/runs",
        json={"mode": "skills", "world": "lanes", "player": PLAYER, "name": "Woolly Ram"},
    )
    assert response.status_code == 201
    assert response.json()["glance"] == []


def test_eye_needs_seven_looks_to_start(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    worlds = bank.worlds()
    monkeypatch.setattr(
        bank, "worlds", lambda: worlds | {"lanes": replace(worlds["lanes"], looks=())}
    )
    response = client.post(
        "/api/runs",
        json={"mode": "eye", "world": "lanes", "player": PLAYER, "name": "Woolly Ram"},
    )
    assert (response.status_code, response.json()) == (422, {"detail": "no_looks"})


def test_eye_picture_is_grey_until_a_colour_is_picked(client: TestClient) -> None:
    run = start(client, "eye")["run"]
    call = client.post(f"/api/runs/{run}/next").json()
    state = call_of(client, run)
    row = store_of(client).run(run)
    assert row is not None
    look = bank.worlds()["lanes"].looks[row["state"]["look"]]
    hidden = client.get(f"/api/runs/{run}/look")
    assert hidden.headers["cache-control"] == "no-store"
    assert look.colour.encode() not in hidden.content
    index = call["answers"].index(state["valid"][0])
    picked = post(client, run, "pick", picks=[index], ms=0, aim=1).json()
    assert (picked["base"], picked["hand"], picked["points"]) == (1000, 200, 1200)
    assert look.colour.encode() in client.get(f"/api/runs/{run}/look").content
    topic = state["topic"]
    assert store_of(client).crowd("lanes", topic)[look.name]["picks_n"] == 1
    row = store_of(client).run(run)
    assert row is not None
    assert row["state"]["log"][-1]["aim"] == 1

    run = start(client, "eye")["run"]
    call = client.post(f"/api/runs/{run}/next").json()
    while call["level"] < looks.CLOSE:
        post(client, run, "pick", picks=[0], ms=0)
        call = client.post(f"/api/runs/{run}/next").json()
    state = call_of(client, run)
    neighbor = next(answer for answer, points in state["worth"].items() if points == 400)
    result = post(client, run, "pick", picks=[call["answers"].index(neighbor)], ms=60_000).json()
    assert (result["base"], result["points"]) == (400, 400)


def test_eye_skin_hides_the_answer_and_picture_until_picked(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    cache = (bank.worlds, bank.shelves, bank.index)
    for clear in cache:
        clear.cache_clear()
    try:
        for world in bank.ORDER:
            lines = [f"name = 'Space {world}'", "blurb = ''", "teams = []", "take = []"]
            for i, colour in enumerate(
                ("#e0413f", "#3f7fe8", "#5fc93c", "#f2bd2e", "#f08a24", "#a24fe0")
            ):
                lines.extend(
                    [
                        "",
                        "[[look]]",
                        f'name = "colour {i}"',
                        f'colour = "{colour}"',
                        'rows = "m"',
                    ]
                )
            lines.extend(
                [
                    "",
                    "[[look]]",
                    'name = "the blue skin"',
                    'others = ["red skin", "gold skin", "green skin"]',
                    'file = "skin"',
                ]
            )
            (tmp_path / f"{world}.toml").write_text("\n".join(lines))
        folder = tmp_path / "art" / "site" / "looks"
        folder.mkdir(parents=True)
        (folder / "skin-1.webp").write_bytes(b"hidden skin")
        (folder / "skin.webp").write_bytes(b"full skin")
        monkeypatch.setenv("OFFMETA_PACKS", str(tmp_path))
        client = TestClient(create_app(":memory:"))
        run = client.post(
            "/api/runs",
            json={"mode": "eye", "world": "site", "player": PLAYER, "name": "Woolly Ram"},
        ).json()["run"]
        missing = client.get(f"/api/runs/{run}/look")
        assert (missing.status_code, missing.json()) == (404, {"detail": "no_run"})
        first = client.post(f"/api/runs/{run}/next").json()
        first_state = call_of(client, run)
        post(client, run, "pick", picks=[first["answers"].index(first_state["valid"][0])], ms=0)
        skin = client.post(f"/api/runs/{run}/next").json()
        assert skin["kind"] == "skin"
        assert {"worth", "valid", "topic", "look"}.isdisjoint(skin)
        assert client.get(f"/api/runs/{run}/look").content == b"hidden skin"
        skin_state = call_of(client, run)
        correct = skin_state["valid"][0]
        picked = post(
            client, run, "pick", picks=[skin["answers"].index(correct)], ms=0, aim=1
        ).json()
        assert (picked["base"], picked["hand"], picked["points"]) == (1000, 200, 1200)
        assert client.get(f"/api/runs/{run}/look").content == b"full skin"
        for _ in range(5):
            call = client.post(f"/api/runs/{run}/next").json()
            state = call_of(client, run)
            post(client, run, "pick", picks=[call["answers"].index(state["valid"][0])], ms=0)
        final = client.get(f"/api/runs/{run}/look")
        assert final.status_code == 200
        assert final.headers["cache-control"] == "no-store"
        assert any(look.colour.encode() in final.content for look in bank.worlds()["site"].looks)
        assert client.get("/api/runs/missing/look").json() == {"detail": "no_run"}
    finally:
        for clear in cache:
            clear.cache_clear()


def test_rules_read_letters_only() -> None:
    assert bank.letters("chef's hat") == "CHEFSHAT"
    starts = next(q for q in bank.worlds()["lanes"].questions if q.text.endswith("starts with S"))
    assert all(a.upper().startswith("S") for a in starts.valid)
    assert not any(a.upper().startswith("S") for a in starts.bait)


def test_typed_words_find_their_answer() -> None:
    match, topic = bank.match, "a monster from fantasy games"
    assert match("lanes", topic, "The Unicorns") == "unicorn"
    assert match("lanes", topic, "minotuar") == "minotaur"
    assert match("lanes", topic, "Vampire") == "vampire"  # from the wider list
    assert match("lanes", topic, "rok") is None  # too short for a guess
    assert match("lanes", topic, "narwhal") is None
    assert match("lanes", topic, "  ") is None


def test_wide_lists_hold_no_wolf_and_leave_enough_to_type() -> None:
    for world in bank.worlds().values():
        typed = [q for q in world.questions if q.typed]
        assert len({q.topic for q in typed}) > game.RECENT
        for q in typed:
            wolves = {bank.letters(b) for b in q.bait} - {bank.letters(a) for a in q.valid}
            assert not wolves & {bank.letters(a) for a in q.typed}, q.text
            assert len(set(q.typed)) == len(q.typed), q.text


@pytest.mark.parametrize("mode", ["mix", "climb", "type"])
def test_draw_fills_the_screen_for_every_step(mode: game.Mode) -> None:
    for world in bank.worlds().values():
        for seed in range(30):
            asked: list[str] = []
            for number in range(14):
                at = game.step(mode, number)
                if at is None:
                    break
                question, shown = game.draw(world, at, asked, Random(seed * 100 + number))
                assert len(shown) == len(set(shown)) == at.valid + at.bait
                assert sum(a in question.valid for a in shown) == at.valid
                if at.kind == "type":
                    assert len(question.typed) >= game.ROOM * at.need
                if at.kind == "hunt":
                    assert at.need == at.bait
                if number < 7:
                    assert question.topic not in asked
                asked.append(question.topic)


def test_a_warm_up_shows_what_most_players_know() -> None:
    world, at = bank.worlds()["lanes"], game.Step("shoot", 1, 4, 1, 14)
    for seed in range(200):
        question, shown = game.draw(world, at, [], Random(seed))
        known = question.valid[: max(game.KNOWN, len(question.valid) // 3)]
        assert question.level > 1 or set(shown) & set(question.valid) <= set(known)


def test_rare_answers_are_worth_more_and_picks_move_them() -> None:
    rates = {
        "dragon": game.rate(game.guess(1), 0, 0),
        "selkie": game.rate(game.guess(0), 0, 0),
        "ogre": game.rate(game.guess(0.5), 0, 0),
    }
    points = game.worth(rates)
    assert points["dragon"] == game.BOTTOM
    assert points["selkie"] == game.TOP
    assert game.BOTTOM < points["ogre"] < game.TOP
    crowded = game.worth(rates | {"selkie": game.rate(game.guess(0), 40, 40)})
    assert crowded["selkie"] < points["selkie"]


LADDER = Ladder.of(
    {
        "ranks": [["Tin", "#aaaaaa"], ["Copper", "#cc8844"], ["Star", "#ffffff"]],
        "divisions": 2,
        "down": True,
        "unit": "TP",
    }
)


@pytest.mark.parametrize(
    ("rating", "name", "rank", "after"),
    [
        (0, "Tin II", 0, "Tin I"),
        (870, "Tin I", 0, "Copper II"),
        (1050, "Copper II", 1, "Copper I"),
        (1250, "Copper I", 1, "Star"),
        (1999, "Star", 2, None),
    ],
)
def test_a_rating_has_a_place_on_the_ladder(
    rating: float, name: str, rank: int, after: str | None
) -> None:
    found = LADDER.standing(rating)
    assert (found["name"], found["rank"], found["next"]) == (name, rank, after)
    assert 0 <= found["points"] < 100 or after is None  # the last rank has no end


def test_each_world_has_its_own_rank_and_ranks_its_questions(client: TestClient) -> None:
    for world in bank.worlds().values():
        ranks = {int(q.hard * len(world.ladder.ranks)) for q in world.questions}
        assert max(ranks) < len(world.ladder.ranks)
    assert set(client.get(f"/api/players/{PLAYER}").json().values()) == {None}
    good = play(client, start(client)["run"], first(bait=False))["result"]
    assert good["best"] is None
    bad = play(client, start(client)["run"], first(bait=True))["result"]
    assert bad["rank"]["step"] == 0 < good["rank"]["step"]
    assert bad["best"] == good["rank"]  # a bad run takes nothing away
    assert client.get(f"/api/players/{PLAYER}").json() == {"lanes": good["rank"], "site": None}


def test_every_session_ends_in_three_minutes() -> None:
    # the longest the browser shows a question before its clock and an answer after it, see
    # `READ_MS`, `SHOW_MS` and `SHOW_MORE_MS` in use-run.ts
    for steps in game.STEPS.values():
        assert sum(at.seconds + 2 + (5 if at.need > 1 else 3.6) for at in steps) < 180


def test_names() -> None:
    assert names.clean("  Woolly   Ram ") == "Woolly Ram"
    assert names.clean("f.u.c.k") is None
    assert names.clean("<b>x</b>") is None
    rng = Random(1)
    assert all(names.clean(names.suggest(rng)) for _ in range(500))


def test_a_run_from_start_to_board(client: TestClient) -> None:
    run = start(client)
    assert run["calls"] == 7
    out = play(client, run["run"], first(bait=False))
    result = out["result"]
    assert result["score"] == out["total"] > 0
    assert (result["place"], result["runs"]) == (1, 1)
    assert client.post(f"/api/runs/{run['run']}/next").status_code == 409

    board = client.get("/api/board?mode=climb").json()
    assert [r["name"] for r in board["rows"]] == ["Woolly Ram"]
    assert board["totals"] == {"runs": 1, "picks": 7}
    assert PLAYER not in str(board)


def test_the_call_hides_what_is_bait(client: TestClient) -> None:
    run = start(client)["run"]
    call = client.post(f"/api/runs/{run}/next").json()
    assert {"bait", "topic", "since"}.isdisjoint(call)
    again = client.post(f"/api/runs/{run}/next").json()
    assert again.pop("spent") > call.pop("spent")  # a reload does not win time
    assert again == call


def test_run_seed_is_not_returned_by_game_endpoints(client: TestClient) -> None:
    response = client.post(
        "/api/runs",
        json={"mode": "climb", "world": "lanes", "player": PLAYER, "name": "Woolly Ram"},
    )
    assert response.status_code == 201
    run = response.json()["run"]
    row = store_of(client).run(run)
    assert row is not None
    secret = row["state"].get("secret")
    assert isinstance(secret, str)
    assert secret not in response.text

    call = client.post(f"/api/runs/{run}/next")
    assert call.status_code == 200
    assert secret not in call.text

    picked = client.post(f"/api/runs/{run}/pick", json={"number": 0, "picks": [0], "ms": 0})
    assert picked.status_code == 200
    assert secret not in picked.text


def test_bait_and_a_late_pick_score_nothing(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    out = play(client, start(client)["run"], first(bait=True))
    assert out["total"] == 0
    assert out["result"]["rarest"] is None

    run = start(client)["run"]
    client.post(f"/api/runs/{run}/next")
    real = app_module.time.time
    monkeypatch.setattr(app_module.time, "time", lambda: real() + 60)
    late = post(client, run, "pick", picks=[0], ms=1, aim=1).json()
    assert late["picks"] == [None]
    assert late["total"] == 0


def test_scout_points_at_a_bait_once(client: TestClient) -> None:
    run = start(client)["run"]
    client.post(f"/api/runs/{run}/next")
    found = post(client, run, "scout").json()["bait"]
    assert call_of(client, run)["bait"][found]
    assert post(client, run, "scout").status_code == 409


def typed_call(client: TestClient) -> tuple[str, dict]:
    run = start(client, "type")["run"]
    call = client.post(f"/api/runs/{run}/next").json()
    assert (call["kind"], call["answers"]) == ("type", [])
    assert call["fits"] > 50
    return run, call_of(client, run)


def test_a_typed_call(client: TestClient) -> None:
    run, call = typed_call(client)
    say = lambda text: post(client, run, "type", text=text).json()  # noqa: E731
    assert say("qwertyuiop") == {"miss": "unknown"}
    rare = call["valid"][-1]
    hit = say(rare.upper())
    assert post(client, run, "type", text=rare, have=0).json() == hit  # the reply got lost
    assert hit["answer"] == rare
    assert hit["done"]
    assert say(rare) == {"detail": "no_call"}  # one answer was asked for
    out = post(client, run, "pick", picks=[None], ms=0).json()
    assert out["picks"] == [0]
    assert out["answers"][0]["answer"] == rare
    assert len(out["answers"]) == 1 + app_module.COMMON + app_module.RARE
    assert out["base"] == hit["points"]
    # the next call wants more than one, or a rule: half of the answers is half of the points
    while client.post(f"/api/runs/{run}/next").json()["need"] == 1:
        post(client, run, "pick", picks=[None])
    word = call_of(client, run)["valid"][0]
    points = say(word)["points"]
    assert say(word) == {"miss": "taken"}
    out = post(client, run, "pick", picks=[None]).json()
    assert out["base"] == round(points / 2)


def test_typing_after_the_clock_is_refused(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    run, call = typed_call(client)
    real = app_module.time.time
    monkeypatch.setattr(app_module.time, "time", lambda: real() + 60)
    late = post(client, run, "type", text=call["valid"][0])
    assert late.json() == {"detail": "too_late"}


def test_the_secret_is_found_by_its_clues(client: TestClient) -> None:
    run = start(client, "secret")["run"]
    shown = client.post(f"/api/runs/{run}/next").json()
    call = call_of(client, run)
    (secret,) = call["valid"]
    assert secret not in str(shown | {"names": []})  # the list has every name, so it tells nothing
    guess = next(n for n in shown["names"] if n != secret)
    said = post(client, run, "type", text=guess).json()
    puzzle = next(p for p in bank.worlds()["lanes"].puzzles if p.topic == call["topic"])
    assert 0 < len(said["clues"]) <= bank.CLUES
    for clue in said["clues"]:
        assert clue["words"] in puzzle.true[guess]
        assert clue["shared"] == (clue["words"] in puzzle.true[secret])
    assert not said["done"]
    assert client.post(f"/api/runs/{run}/next").json()["clues"] == [said["clues"]]  # a reload
    assert post(client, run, "type", text=guess).json() == {"miss": "taken"}
    assert post(client, run, "type", text=secret).json()["done"]
    assert post(client, run, "type", text=shown["names"][-1]).status_code == 409
    out = post(client, run, "pick", picks=[None]).json()
    assert out["base"] == game.found(2)
    assert out["health"] == round(100 - (game.TOP - game.found(2)) / game.TOP * 100 / 3)
    assert store_of(client).totals()["picks"] == 0  # looking for one answer is no opinion


def test_a_secret_nobody_finds_pays_nothing(client: TestClient) -> None:
    run = start(client, "secret")["run"]
    names = client.post(f"/api/runs/{run}/next").json()["names"]
    (secret,) = call_of(client, run)["valid"]
    wrong = [n for n in names if n != secret][:6]
    done = [post(client, run, "type", text=n).json()["done"] for n in wrong]
    assert done == [False] * 5 + [True]
    out = post(client, run, "pick", picks=[0]).json()
    assert (out["picks"], out["points"]) == ([None], 0)
    assert out["answers"][0]["answer"] == secret


def test_an_unsure_fact_gives_no_clue() -> None:
    true = {"Moon": frozenset({"big", "grey"}), "Sun": frozenset({"big"})}
    puzzle = bank.Puzzle("a ball", ("Moon", "Sun"), true, {"Sun": frozenset({"grey"})})
    assert puzzle.clues("Moon", "Sun") == [("big", True)]


def test_a_hunt_pays_for_wolves_only(client: TestClient) -> None:
    run = start(client, "mix")["run"]
    for _ in range(2):
        client.post(f"/api/runs/{run}/next")
        post(client, run, "pick", picks=[None])
    call = client.post(f"/api/runs/{run}/next").json()
    assert call["kind"] == "hunt"
    bait = call_of(client, run)["bait"]
    assert post(client, run, "pick", picks=[1, 1]).status_code == 422  # one target, one shot
    picks = [bait.index(True), bait.index(False)]
    assert post(client, run, "pick", picks=picks).json()["base"] == round(game.TOP / call["need"])


def test_hiding_pays_for_the_favourites_of_the_flock() -> None:
    rates = {"a": 0.5, "b": 0.4, "c": 0.3, "d": 0.2, "e": 0.1, "f": 0.05}
    assert game.hidden(rates, ["a", "c", "b"]) == game.TOP
    assert game.hidden(rates, ["b", "a", "f"]) == 2 * game.HIDE_HIT
    assert game.hidden(rates, []) == 0


def test_a_mix_has_every_kind_and_gets_harder(client: TestClient) -> None:
    assert {s.kind for s in game.MIX} == {"shoot", "type", "hunt", "hide", "take"}
    run, kinds = start(client, "mix")["run"], []
    for _ in game.MIX:
        call = client.post(f"/api/runs/{run}/next").json()
        kinds.append(call["kind"])
        picks = list(range(call["need"])) if call["answers"] else [None]
        post(client, run, "pick", picks=picks, ms=0, aim=1).json()
    assert kinds == [s.kind for s in game.MIX]


def test_a_pick_sent_twice_counts_once_and_never_for_the_next_call(client: TestClient) -> None:
    run = start(client)["run"]
    client.post(f"/api/runs/{run}/next")
    one = post(client, run, "pick", picks=[0]).json()
    client.post(f"/api/runs/{run}/next")
    assert post(client, run, "pick", number=0, picks=[1]).json() == one
    assert call_of(client, run)["number"] == 1
    for action in ("pick", "scout", "type"):
        late = post(client, run, action, number=5, picks=[0], text="orc")
        assert late.json() == {"detail": "no_call"}
    end = play(client, run, first(bait=False))
    assert post(client, run, "pick", picks=[0]).json() == end  # also after the last call


def test_the_browser_cannot_claim_to_be_fast(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    run = start(client)["run"]
    call = client.post(f"/api/runs/{run}/next").json()
    real = app_module.time.time
    monkeypatch.setattr(app_module.time, "time", lambda: real() + call["seconds"] + 2)
    good = call_of(client, run)["bait"].index(False)
    out = post(client, run, "pick", picks=[good], ms=0, aim=0).json()
    assert 0 < out["hand"] < game.SPEED / 4


def test_every_listed_answer_is_accepted_as_itself() -> None:
    for world in bank.worlds().values():
        for question in world.questions:
            for answer in question.typed:
                found = bank.match(world.id, question.topic, answer, question.typed)
                assert found == answer, (world.id, question.text, answer)


TABLE: dict = {
    "ask": "a planet",
    "bait": ["Moon", "Sun", "Pluto", "Ceres"],
    "alias": {"red one": "Mars"},
    "rows": """
      Earth | rock moons
      Mars | rock moons
      Jupiter | gas moons ring
      Saturn | gas moons ring
      Venus | rock
      Uranus | gas moons ring
      Neptune | gas moons ring
      Mercury | rock""",
    "facts": {
        "body": {"rock": ["made of rock", 1], "gas": ["made of gas", 1]},
        "sky": {"moons": ["with a moon", 2], "ring": ["with a ring", 3]},
    },
}


def test_tables_of_facts_become_questions() -> None:
    asked = {q.text: q for _, q in facts.Table(TABLE).questions()}
    assert set(asked) == {
        "A planet",
        "A planet made of rock",
        "A planet made of gas",
        "A planet with a ring",
    }  # "with a moon" leaves two wolves only, and every ring means gas anyway
    assert asked["A planet made of rock"].valid == ("Earth", "Mars", "Venus", "Mercury")
    assert "Earth" in asked["A planet with a ring"].bait
    assert asked["A planet"].bait == ("Moon", "Sun", "Pluto", "Ceres")
    levels = [q.level for q in facts.pick([facts.Table(TABLE)], "x")]
    assert levels == sorted(levels)


@pytest.mark.parametrize(
    ("moon", "text"),
    [
        ("with a moon", "A planet with a moon that you can walk on"),
        ("that has a moon", "A planet that you can walk on and that has a moon"),
    ],
)
def test_two_facts_read_as_one_sentence(moon: str, text: str) -> None:
    raw = TABLE | {
        "facts": {
            "body": {"rock": ["that you can walk on", 1], "gas": ["made of gas", 1]},
            "sky": {"moons": [moon, 2], "ring": ["with a ring", 3]},
        },
        "rows": TABLE["rows"].replace("Venus | rock", "Venus | rock moons\nEris | rock moons"),
    }
    assert text in {q.text for _, q in facts.Table(raw).questions()}


@pytest.mark.parametrize(
    "change",
    [
        {"rows": "Earth | rock\nEarth | rock"},
        {"rows": "Earth | wood"},
        {"bait": ["Mars"]},
        {"alias": {"x": "Vulcan"}},
    ],
)
def test_a_table_with_a_slip_is_refused(change: dict) -> None:
    with pytest.raises(ValueError, match="a planet"):
        facts.Table(TABLE | change)


def test_an_unsure_fact_makes_an_answer_neither_right_nor_wrong() -> None:
    rows = TABLE["rows"].replace("Venus | rock", "Venus | ?rock")
    asked = {
        q.text: q for _, q in facts.Table(TABLE | {"rows": rows + "\nVulcan | rock"}).questions()
    }
    question = asked["A planet made of rock"]
    assert "Venus" not in question.valid + question.bait
    assert "Venus" in asked["A planet"].valid


def test_a_folder_of_packs_replaces_ours(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    table = "ask = 'a planet'\nrows = '''\nEarth\nMars\nVenus\nSaturn\n'''\n"
    table += "bait = ['Moon', 'Sun', 'Pluto', 'Ceres']\nalias = { 'red one' = 'Mars' }\n"
    look = '\n[[look]]\nname = "a sign"\ncolour = "#123456"\nask = "Name this sign"\nrows = "m"\n'
    for world in bank.ORDER:
        head = f"name = 'Space {world}'\nblurb = ''\nteams = ['Team Blue']\ntake = []\n[[table]]\n"
        (tmp_path / f"{world}.toml").write_text(head + table + look)
    monkeypatch.setenv("OFFMETA_PACKS", str(tmp_path))
    caches = (bank.worlds, bank.shelves, bank.index)
    for cache in caches:
        cache.cache_clear()
    try:
        assert bank.worlds()["site"].name == "Space site"
        assert [q.text for q in bank.worlds()["site"].questions][:1] == ["A planet"]
        assert bank.worlds()["site"].looks[0].text == "Name this sign"
        assert bank.match("site", "a planet", "Red One") == "Mars"
        icons = tmp_path / "art" / "site" / "icons"
        icons.mkdir(parents=True)
        (icons / "MARS.webp").write_bytes(b"x")
        (tmp_path / "art" / "site" / "card.jpg").write_bytes(b"x")
        client = TestClient(create_app(":memory:"))
        site = client.get("/api/worlds").json()["worlds"][1]
        assert (site["art"], site["icons"]) == ({"card": "/art/site/card.jpg"}, ["MARS"])
        assert site["teams"] == ["Team Blue"]
        assert client.get(site["art"]["card"]).status_code == 200
        body = {
            "mode": "climb",
            "world": "site",
            "player": PLAYER,
            "name": "Woolly Ram",
        }
        started = client.post("/api/runs", json=body | {"team": "Team Blue"})
        assert started.status_code == 201
        run = started.json()["run"]
        store_of(client).save_run(run, {}, 10, 0.5)
        board = client.get("/api/board?mode=climb&world=site&days=all").json()
        assert board["rows"][0]["team"] == "Team Blue"
        unknown = client.post("/api/runs", json=body | {"team": "Unknown"})
        assert unknown.status_code == 422
        assert unknown.json() == {"detail": "bad_team"}
        no_team = client.post("/api/runs", json=body)
        assert no_team.status_code == 201
        no_team_row = store_of(client).run(no_team.json()["run"])
        assert no_team_row is not None
        assert no_team_row["team"] is None
    finally:
        for cache in caches:
            cache.cache_clear()


def test_an_old_database_keeps_its_runs_and_gets_a_team_column(tmp_path: Path) -> None:
    path = tmp_path / "old.sqlite"
    with sqlite3.connect(path) as db:
        db.execute(
            """CREATE TABLE run (
                id TEXT PRIMARY KEY, player TEXT NOT NULL, name TEXT NOT NULL, mode TEXT NOT NULL,
                world TEXT NOT NULL, day TEXT NOT NULL, started REAL NOT NULL, state TEXT NOT NULL,
                score INTEGER, rating REAL)"""
        )
        db.execute(
            "INSERT INTO run VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            ("old-run", PLAYER, "Woolly Ram", "climb", "lanes", "2026-12-29", 1, "{}", 10, 0.5),
        )

    store = app_module.Store(path)
    row = store.run("old-run")
    assert row is not None
    assert (row["name"], row["score"], row["team"]) == ("Woolly Ram", 10, None)


def test_numbers_that_are_none_are_refused(client: TestClient) -> None:
    run = start(client)["run"]
    client.post(f"/api/runs/{run}/next")
    for body in ('"picks":[0],"aim":NaN', '"picks":[0],"ms":Infinity', '"picks":[1e400]'):
        assert (
            client.post(f"/api/runs/{run}/pick", content=f'{{"number":0,{body}}}').status_code
            == 422
        )


def test_movers_show_what_players_overpick(client: TestClient) -> None:
    store = store_of(client)
    for _ in range(6):
        store.showed(
            "lanes", "a monster from fantasy games", ["dragon", "selkie", "roc"], ["selkie"], 0
        )
    board = client.get("/api/board").json()
    assert board["nerfed"][0]["answer"] == "selkie"
    assert (board["nerfed"][0]["picks_n"], board["nerfed"][0]["shown_n"]) == (6, 6)
    assert board["buffed"][0]["answer"] == "dragon"
