from collections.abc import Callable, Sequence
from random import Random
from typing import TYPE_CHECKING, cast

import pytest
from fastapi.testclient import TestClient

from offmeta import app as app_module
from offmeta import bank, facts, game, names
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


@pytest.mark.parametrize("mode", ["climb", "duel", "survival", "hunt", "hide", "mix", "type"])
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


def test_rating_moves_towards_the_run() -> None:
    assert game.new_rating(1000, 0, 1) > game.new_rating(1000, 5, 1) > 1000
    assert game.new_rating(1000, 5, 0) < 1000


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
    play(client, start(client)["run"], first(bait=False))
    worlds = client.get(f"/api/players/{PLAYER}").json()["worlds"]
    assert [w for w, at in worlds.items() if at["games"]] == ["lanes"]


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
    late = post(client, run, "pick", picks=[0], ms=1, aim=1).json()
    assert late["picks"] == [None]
    assert late["total"] == [0]


def test_scout_points_at_a_bait_once(client: TestClient) -> None:
    run = start(client)["run"]
    client.post(f"/api/runs/{run}/next")
    found = post(client, run, "scout").json()["bait"]
    assert call_of(client, run)["bait"][found]
    assert post(client, run, "scout").status_code == 409


def test_survival_ends_after_three_lives(client: TestClient) -> None:
    out = play(client, start(client, "survival")["run"], lambda _: [None])
    assert out["lives"] == 0
    assert len(out["result"]["log"]) == game.LIVES


def test_survival_asks_for_rarer_answers_every_time(client: TestClient) -> None:
    lines = [step.line for n in range(game.SURVIVAL_MAX) if (step := game.step("survival", n))]
    assert lines == sorted(lines)
    assert lines[0] < lines[-1] == game.LINE_TOP
    run = start(client, "survival")["run"]
    line = client.post(f"/api/runs/{run}/next").json()["line"]
    call = call_of(client, run)
    fame = bank.worlds()["lanes"].fame[call["topic"]]
    common = max((a for a in call["answers"] if a in call["valid"]), key=lambda a: fame[a])
    body = {"picks": [call["answers"].index(common)], "ms": 0, "aim": 1}
    out = post(client, run, "pick", **body).json()
    assert out["scores"][0]["base"] == game.BOTTOM < line
    assert out["lives"] == game.LIVES - 1


def duel_call(client: TestClient, run: str, choose: Choice) -> dict:
    client.post(f"/api/runs/{run}/next")
    state = call_of(client, run)
    body = {"picks": choose(list(zip(state["answers"], state["bait"], strict=True)))}
    return post(client, run, "pick", **body).json()


def test_in_a_duel_a_wolf_that_guesses_right_takes_the_points(client: TestClient) -> None:
    def two(truth: Truth) -> list[int]:
        return [i for i, (_, bait) in enumerate(truth) if not bait][:2]

    run = start(client, "duel")
    assert run["calls"] == 6
    apart = duel_call(client, run["run"], two)  # left is the sheep and gets away
    assert not apart["caught"]
    assert [s["points"] > 0 for s in apart["scores"]] == [True, False]
    same = duel_call(client, run["run"], lambda t: two(t)[:1] * 2)  # now right is the sheep
    assert same["caught"]
    assert [s["points"] > 0 for s in same["scores"]] == [True, False]
    apart = duel_call(client, run["run"], two)
    again = duel_call(client, run["run"], two)
    assert [s["points"] > 0 for s in again["scores"]] == [False, True]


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
    assert out["scores"][0]["base"] == hit["points"]
    # the next call wants more than one, or a rule: half of the answers is half of the points
    while client.post(f"/api/runs/{run}/next").json()["need"] == 1:
        post(client, run, "pick", picks=[None])
    word = call_of(client, run)["valid"][0]
    points = say(word)["points"]
    assert say(word) == {"miss": "taken"}
    out = post(client, run, "pick", picks=[None]).json()
    assert out["scores"][0]["base"] == round(points / 2)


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
    assert out["scores"][0]["base"] == game.found(2)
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
    assert (out["picks"], out["scores"][0]["points"]) == ([None], 0)
    assert out["answers"][0]["answer"] == secret


def test_an_unsure_fact_gives_no_clue() -> None:
    true = {"Moon": frozenset({"big", "grey"}), "Sun": frozenset({"big"})}
    puzzle = bank.Puzzle("a ball", ("Moon", "Sun"), true, {"Sun": frozenset({"grey"})})
    assert puzzle.clues("Moon", "Sun") == [("big", True)]


def test_a_hunt_pays_for_wolves_only(client: TestClient) -> None:
    every = play(
        client, start(client, "hunt")["run"], lambda t: [i for i, x in enumerate(t) if x[1]]
    )
    assert every["result"]["share"] == 1
    assert not every["result"]["rated"]
    none = play(
        client, start(client, "hunt")["run"], lambda t: [i for i, x in enumerate(t) if not x[1]][:2]
    )
    assert none["total"] == [0]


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
        out = post(client, run, "pick", picks=picks, ms=0, aim=1).json()
    assert kinds == [s.kind for s in game.MIX]
    assert out["result"]["rated"]


def test_one_target_cannot_be_shot_twice(client: TestClient) -> None:
    run = start(client, "hunt")["run"]
    client.post(f"/api/runs/{run}/next")
    assert post(client, run, "pick", picks=[1, 1]).status_code == 422


def test_daily_is_the_same_for_all_and_once_per_player(client: TestClient) -> None:
    one, two = start(client, "daily"), start(client, "daily", "test-player-2")
    calls = [client.post(f"/api/runs/{r['run']}/next").json() for r in (one, two)]
    assert [c | {"spent": 0} for c in calls[:1]] == [calls[1] | {"spent": 0}]
    assert start(client, "daily")["run"] == one["run"]  # a reload goes on
    play(client, one["run"], lambda _: [None])
    body = {"mode": "daily", "world": "lanes", "player": PLAYER, "name": "Ram"}
    assert client.post("/api/runs", json=body).json() == {"detail": "daily_done"}


def test_leaving_a_bad_climb_still_costs_rating(client: TestClient) -> None:
    run = start(client)["run"]
    client.post(f"/api/runs/{run}/next")
    post(client, run, "pick", picks=[None])
    start(client)
    after = client.get(f"/api/players/{PLAYER}").json()["worlds"]["lanes"]
    assert (after["games"], after["rating"]) == (1, 800)
    assert client.post(f"/api/runs/{run}/next").json() == {"detail": "run_over"}


def games(client: TestClient) -> int:
    worlds = client.get(f"/api/players/{PLAYER}").json()["worlds"]
    return sum(at["games"] for at in worlds.values())


def test_a_run_nobody_played_cannot_be_kept_for_later(client: TestClient) -> None:
    kept = start(client)["run"]
    start(client)
    assert client.post(f"/api/runs/{kept}/next").status_code == 404
    assert games(client) == 0


def test_a_daily_left_yesterday_counts(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    run = start(client, "daily")["run"]
    client.post(f"/api/runs/{run}/next")
    post(client, run, "pick", picks=[None])
    start(client)
    assert games(client) == 0  # it can still go on today
    monkeypatch.setattr(app_module, "_today", lambda: "2999-01-01")
    start(client)
    assert games(client) == 1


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
    assert 0 < out["scores"][0]["flick"] < game.SPEED / 4


def test_a_duel_where_one_side_sends_nothing(client: TestClient) -> None:
    run = start(client, "duel")["run"]
    for _ in range(2):
        client.post(f"/api/runs/{run}/next")
        out = post(client, run, "pick", picks=[0])
        assert out.status_code == 200
        assert len(out.json()["scores"]) == 2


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
    for world in bank.ORDER:
        head = f"name = 'Space {world}'\nblurb = ''\ntake = []\n[[table]]\n"
        (tmp_path / f"{world}.toml").write_text(head + table)
    monkeypatch.setenv("OFFMETA_PACKS", str(tmp_path))
    caches = (bank.worlds, bank.shelves, bank.index)
    for cache in caches:
        cache.cache_clear()
    try:
        assert bank.worlds()["site"].name == "Space site"
        assert [q.text for q in bank.worlds()["site"].questions][:1] == ["A planet"]
        assert bank.match("site", "a planet", "Red One") == "Mars"
    finally:
        for cache in caches:
            cache.cache_clear()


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
