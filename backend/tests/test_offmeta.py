from collections.abc import Callable
from random import Random
from typing import TYPE_CHECKING, cast

import pytest
from fastapi.testclient import TestClient

from offmeta import app as app_module
from offmeta import bank, game, names
from offmeta.app import create_app

if TYPE_CHECKING:
    from fastapi import FastAPI

    from offmeta.store import Store

type Truth = list[tuple[str, bool]]
type Choice = Callable[[Truth], list[int]]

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


def start(client: TestClient, mode: str = "climb", player: str = PLAYER) -> dict:
    body = {"mode": mode, "world": "lanes", "player": player, "name": "Woolly Ram"}
    response = client.post("/api/runs", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def play(client: TestClient, run: str, choose: Choice, *, aim: float = 1, ms: float = 0) -> dict:
    """Play to the end; `choose` gets the answers with their hidden truth."""
    while True:
        assert client.post(f"/api/runs/{run}/next").status_code == 200
        state = call_of(client, run)
        truth = list(zip(state["answers"], state["bait"], strict=True))
        body = {"picks": choose(truth), "ms": ms, "aim": aim}
        out = client.post(f"/api/runs/{run}/pick", json=body).json()
        if out["result"]:
            return out


def first(*, bait: bool) -> Choice:
    return lambda truth: [next(i for i, (_, b) in enumerate(truth) if b is bait)]


def test_every_world_has_about_a_thousand_questions_and_all_levels() -> None:
    for world in bank.worlds().values():
        assert len(world.questions) > 950
        assert len({q.text for q in world.questions}) == len(world.questions)
        assert set(bank.shelves(world.id)) == set(range(1, bank.LEVELS + 1))


def test_no_answer_is_right_and_bait_at_once() -> None:
    for world in bank.worlds().values():
        for q in world.questions:
            assert not set(q.valid) & set(q.bait), q.text
            assert len(set(q.valid)) == len(q.valid), q.text


def test_rules_read_letters_only() -> None:
    assert bank.letters("chef's hat") == "CHEFSHAT"
    starts = next(q for q in bank.worlds()["lanes"].questions if q.text.endswith("starts with S"))
    assert all(a.upper().startswith("S") for a in starts.valid)
    assert not any(a.upper().startswith("S") for a in starts.bait)


@pytest.mark.parametrize("mode", ["climb", "duel", "survival"])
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
                if number < 7:
                    assert question.topic not in asked
                asked.append(question.topic)


def test_rare_answers_are_worth_more_and_picks_move_them() -> None:
    rates = {
        "dragon": game.rate(1, 0, 0),
        "selkie": game.rate(0, 0, 0),
        "ogre": game.rate(0.5, 0, 0),
    }
    points = game.worth(rates)
    assert points["dragon"] == game.BOTTOM
    assert points["selkie"] == game.TOP
    assert game.BOTTOM < points["ogre"] < game.TOP
    crowded = game.worth(rates | {"selkie": game.rate(0, 40, 40)})
    assert crowded["selkie"] < points["selkie"]


def test_rating_moves_towards_the_run_and_ranks_follow() -> None:
    assert game.new_rating(1000, 0, 1) > game.new_rating(1000, 5, 1) > 1000
    assert game.new_rating(1000, 5, 0) < 1000
    assert game.rank(0) == 0
    assert game.rank(1650) == len(game.RANKS) - 1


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
    assert result["score"][0] == out["total"][0] > 0
    assert result["after"]["rating"] != result["before"]["rating"]
    assert (result["place"], result["runs"]) == (1, 1)
    assert client.post(f"/api/runs/{run['run']}/next").status_code == 409

    board = client.get("/api/board").json()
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


def test_bait_and_a_late_pick_score_nothing(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    out = play(client, start(client)["run"], first(bait=True))
    assert out["total"] == [0]
    assert out["result"]["rarest"] is None

    run = start(client)["run"]
    client.post(f"/api/runs/{run}/next")
    real = app_module.time.time
    monkeypatch.setattr(app_module.time, "time", lambda: real() + 60)
    late = client.post(f"/api/runs/{run}/pick", json={"picks": [0], "ms": 1, "aim": 1}).json()
    assert late["picks"] == [None]
    assert late["total"] == [0]


def test_scout_points_at_a_bait_once(client: TestClient) -> None:
    run = start(client)["run"]
    client.post(f"/api/runs/{run}/next")
    found = client.post(f"/api/runs/{run}/scout").json()["bait"]
    assert call_of(client, run)["bait"][found]
    assert client.post(f"/api/runs/{run}/scout").status_code == 409


def test_survival_ends_after_three_lives(client: TestClient) -> None:
    out = play(client, start(client, "survival")["run"], first(bait=True))
    assert out["lives"] == 0
    assert len(out["result"]["log"]) == game.LIVES


def test_a_duel_pays_nothing_for_the_same_pick(client: TestClient) -> None:
    same = first(bait=False)
    out = play(client, start(client, "duel")["run"], lambda t: same(t) * 2)
    assert out["mirror"]
    assert out["total"] == [0, 0]
    assert [s["points"] for s in out["result"]["log"][0]["sides"]] == [0, 0]


def test_daily_is_the_same_for_all_and_once_per_player(client: TestClient) -> None:
    one, two = start(client, "daily"), start(client, "daily", "test-player-2")
    calls = [client.post(f"/api/runs/{r['run']}/next").json() for r in (one, two)]
    assert [c | {"spent": 0} for c in calls[:1]] == [calls[1] | {"spent": 0}]
    assert start(client, "daily")["run"] == one["run"]  # a reload goes on
    play(client, one["run"], first(bait=False))
    body = {"mode": "daily", "world": "lanes", "player": PLAYER, "name": "Ram"}
    assert client.post("/api/runs", json=body).json() == {"detail": "daily_done"}


def test_leaving_a_bad_climb_still_costs_rating(client: TestClient) -> None:
    run = start(client)["run"]
    client.post(f"/api/runs/{run}/next")
    client.post(f"/api/runs/{run}/pick", json={"picks": [None]})
    start(client)
    after = client.get(f"/api/players/{PLAYER}").json()
    assert (after["games"], after["rating"]) == (1, 800)
    assert client.post(f"/api/runs/{run}/next").json() == {"detail": "run_over"}


def test_numbers_that_are_none_are_refused(client: TestClient) -> None:
    run = start(client)["run"]
    client.post(f"/api/runs/{run}/next")
    for body in ('{"picks":[0],"aim":NaN}', '{"picks":[0],"ms":Infinity}', '{"picks":[1e400]}'):
        assert client.post(f"/api/runs/{run}/pick", content=body).status_code == 422


def test_movers_show_what_players_overpick(client: TestClient) -> None:
    store = store_of(client)
    for _ in range(6):
        store.showed("lanes", "a mythical creature", ["dragon", "selkie", "roc"], ["selkie"], 0)
    board = client.get("/api/board").json()
    assert board["nerfed"][0]["answer"] == "selkie"
    assert (board["nerfed"][0]["picks_n"], board["nerfed"][0]["shown_n"]) == (6, 6)
    assert board["buffed"][0]["answer"] == "dragon"
