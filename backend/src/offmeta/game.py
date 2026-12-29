"""The rules of the game: which calls a run asks, what a pick is worth, ratings and ranks.
Pure functions, no database and no clock."""

import itertools
import math
from dataclasses import dataclass
from typing import TYPE_CHECKING, Literal

from offmeta.bank import LEVELS, Question, World, shelves

if TYPE_CHECKING:
    from random import Random

type Mode = Literal["climb", "daily", "survival", "duel"]
MODES: tuple[Mode, ...] = ("climb", "daily", "survival", "duel")


@dataclass(frozen=True)
class Step:
    level: int
    valid: int
    bait: int
    seconds: int


# easy to hard: more targets, more bait and a little less time
CLIMB = (
    Step(1, 4, 1, 14),
    Step(2, 4, 1, 14),
    Step(3, 4, 2, 13),
    Step(4, 4, 2, 13),
    Step(5, 4, 3, 13),
    Step(5, 4, 3, 12),
    Step(6, 4, 4, 14),
)
DUEL = (CLIMB[0], CLIMB[1], CLIMB[2], CLIMB[4], CLIMB[6])
LIVES = 3
SURVIVAL_MAX = 20  # a session stays under three minutes
RECENT = 7  # topics back; a world has 14

TOP, BOTTOM = 1000, 100
AIM = 100  # the most a dead-centre hit adds
SPEED = 100  # the most a fast hit adds
BEST_CALL = TOP + AIM + SPEED
SEEN_BEFORE = 12  # how many showings our own starting guess is worth against real picks
FADE = 0.98  # each showing makes the older ones count a little less, so the meta keeps moving

START_RATING = 1000
RANKS = (
    ("Flock", 0),
    ("Stray", 900),
    ("Drifter", 1050),
    ("Maverick", 1200),
    ("Outlaw", 1350),
    ("Black sheep", 1500),
    ("Offmeta", 1650),
)


def step(mode: Mode, number: int) -> Step | None:
    """The call at this place of a run (0 is the first), None after the last one."""
    if mode == "survival":
        if number >= SURVIVAL_MAX:
            return None
        base = CLIMB[min(number // 2, len(CLIMB) - 1)]
        return Step(base.level, base.valid, base.bait, max(6, 13 - number // 3))
    steps = DUEL if mode == "duel" else CLIMB
    return steps[number] if number < len(steps) else None


def step_count(mode: Mode) -> int:
    """The calls of a run of fixed length."""
    return len(DUEL if mode == "duel" else CLIMB)


def is_double(mode: Mode, number: int) -> bool:
    """The last call of a run counts twice."""
    return mode != "survival" and step(mode, number + 1) is None


def draw(world: World, at: Step, asked: list[str], rng: Random) -> tuple[Question, list[str]]:
    """A question on a topic the run has not touched lately, and the answers to show, mixed."""
    pools: list[list[Question]] = []
    for level in range(at.level, LEVELS + 1):  # a level can run out of new topics: go one up
        families = sorted(shelves(world.id)[level].items())
        fresh = [[q for q in qs if q.topic not in asked[-RECENT:]] for _, qs in families]
        pools = [qs for qs in fresh if qs]
        if pools:
            break
    question = rng.choice(rng.choice(pools))
    # one answer from each part of the list, so a favourite and a rare one are always there
    size = len(question.valid)
    cuts = [size * i // at.valid for i in range(at.valid + 1)]
    shown = [question.valid[rng.randrange(a, b)] for a, b in itertools.pairwise(cuts)]
    shown += rng.sample(question.bait, min(at.bait, len(question.bait)))
    rng.shuffle(shown)
    return question, shown


def guess(fame: float) -> float:
    """Our starting guess of how often an answer is picked when shown: 4% to 60%."""
    return 0.04 * 15**fame


def rate(fame: float, picks: float, shown: float) -> float:
    return (picks + SEEN_BEFORE * guess(fame)) / (shown + SEEN_BEFORE)


def worth(rates: dict[str, float]) -> dict[str, int]:
    """Points per answer: the one most people pick gives BOTTOM, the rarest on screen TOP."""
    logs = {a: math.log(r) for a, r in rates.items()}
    low, high = min(logs.values()), max(logs.values())
    span = (high - low) or 1
    return {
        a: round((BOTTOM + (TOP - BOTTOM) * (high - v) / span) / 10) * 10 for a, v in logs.items()
    }


def flick(aim: float, ms: float, seconds: int) -> int:
    """The hand part of a pick: how close to the centre and how fast."""
    left = max(0.0, 1 - ms / (seconds * 1000))
    return round((AIM * aim + SPEED * left) / 10) * 10


def perfect(mode: Mode, calls: int) -> int:
    return BEST_CALL * (calls + (mode != "survival"))


def new_rating(rating: float, games: int, share: float) -> float:
    """The rating moves towards how well this run was played, in big steps at first."""
    played = 600 + 1400 * share
    pull = 0.5 if games == 0 else 0.3 if games < 3 else 0.15  # noqa: PLR2004
    return rating + pull * (played - rating)


def rank(rating: float) -> int:
    return sum(rating >= floor for _, floor in RANKS) - 1
