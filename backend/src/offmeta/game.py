"""The rules of the game: which calls a run asks, what a pick is worth, ratings and ranks.
Pure functions, no database and no clock."""

import itertools
import math
from dataclasses import dataclass
from typing import TYPE_CHECKING, Literal

from offmeta.bank import LEVELS, Puzzle, Question, World, shelves

if TYPE_CHECKING:
    from collections.abc import Sequence
    from random import Random

    from offmeta.looks import Look

type Kind = Literal["shoot", "type", "hunt", "hide", "take", "secret", "colour", "skin", "drill"]
type Mode = Literal["mix", "climb", "type", "secret", "eye", "skills"]


@dataclass(frozen=True)
class Step:
    kind: Kind
    level: int
    valid: int  # right answers on the screen
    bait: int
    seconds: int
    need: int = 1  # answers to type, wolves to find or favourites to hide in


CLIMB = (
    Step("shoot", 1, 4, 1, 14),
    Step("shoot", 2, 4, 1, 14),
    Step("shoot", 3, 4, 2, 13),
    Step("shoot", 3, 4, 2, 13),
    Step("shoot", 4, 4, 3, 13),
    Step("shoot", 4, 4, 3, 12),
    Step("shoot", 5, 4, 4, 14),
)
# each call is harder than the one before, with one light question to breathe before the end
MIX = (
    Step("shoot", 1, 4, 1, 12),
    Step("type", 1, 0, 0, 16),
    Step("hunt", 2, 4, 3, 12, need=3),
    Step("type", 3, 0, 0, 22, need=2),
    Step("hide", 3, 6, 0, 12, need=3),
    Step("take", 1, 2, 0, 8),
    Step("shoot", 5, 4, 4, 13),
)
TYPE = (
    Step("type", 1, 0, 0, 16),
    Step("type", 2, 0, 0, 16),
    Step("type", 2, 0, 0, 22, need=2),
    Step("type", 3, 0, 0, 22, need=2),
    Step("type", 4, 0, 0, 26, need=3),
    Step("type", 5, 0, 0, 28, need=3),
)
SECRET = (
    Step("secret", 1, 0, 0, 45, need=6),
    Step("secret", 3, 0, 0, 50, need=6),
    Step("secret", 5, 0, 0, 55, need=6),
)
EYE = (
    Step("colour", 1, 1, 4, 10),
    Step("skin", 1, 1, 3, 12),
    Step("colour", 2, 1, 4, 10),
    Step("skin", 3, 1, 3, 12),
    Step("colour", 3, 1, 4, 10),
    Step("skin", 4, 1, 3, 12),
    Step("colour", 5, 1, 4, 10),
)
SKILLS = (Step("drill", 1, 1, 0, 12),) * 10
STEPS: dict[Mode, tuple[Step, ...]] = {
    "mix": MIX,
    "type": TYPE,
    "climb": CLIMB,
    "secret": SECRET,
    "eye": EYE,
    "skills": SKILLS,
}
KNOWN = 8  # answers a warm-up can always show, however short the list
ROOM = 4  # a typed question has this many answers for each one it asks
RECENT = 7  # topics back, or a third of the topics of a small world

TOP, BOTTOM = 1000, 100
AIM = 100  # the most a dead-centre hit adds
SPEED = 100  # the most a fast hit adds
BEST_CALL = TOP + AIM + SPEED
HIDE_HIT, HIDE_FIRST = 300, 100  # an answer of the top three, and the favourite first
GUESS_COST = 120  # what each guess after the first takes off a found secret
SEEN_BEFORE = 12  # how many showings our own starting guess is worth against real picks
FADE = 0.98  # each showing makes the older ones count a little less, so the meta keeps moving


def step(mode: Mode, number: int) -> Step | None:
    """The call at this place of a run (0 is the first), None after the last one."""
    return STEPS[mode][number] if number < len(STEPS[mode]) else None


def is_double(mode: Mode, number: int) -> bool:
    """The last call of a run counts twice."""
    return mode != "skills" and step(mode, number + 1) is None


def _fits(q: Question, at: Step, recent: list[str]) -> bool:
    if at.kind == "type" and len(q.typed) < ROOM * at.need:
        return False
    return q.topic not in recent and len(q.valid) >= at.valid and len(q.bait) >= at.bait


def _known(names: Sequence[str], level: int) -> Sequence[str]:
    """The best known part of a list: a third for a warm-up, all of it at the last level."""
    return names[: max(KNOWN, len(names) * (level + 1) // (LEVELS + 1))]


def draw(world: World, at: Step, asked: list[str], rng: Random) -> tuple[Question, list[str]]:
    """A question on a topic the run has not touched lately, and the answers to show, mixed."""
    recent = asked[-min(RECENT, len(world.fame) // 3) :]
    pools: list[list[Question]] = []
    # a level can run out of new topics: go one up, and at the top back down
    for level in (*range(at.level, LEVELS + 1), *range(at.level - 1, 0, -1)):
        families = sorted(shelves(world.id)[level].items())
        fresh = [[q for q in qs if _fits(q, at, recent)] for _, qs in families]
        pools = [qs for qs in fresh if qs]
        if pools:
            break
    question = rng.choice(rng.choice(pools))
    valid, bait = (_known(names, question.level) for names in (question.valid, question.bait))
    # one answer from each part of the list, so a favourite and a rare one are always there
    size = len(valid)
    cuts = [size * i // at.valid for i in range(at.valid + 1)] if at.valid else []
    shown = [valid[rng.randrange(a, b)] for a, b in itertools.pairwise(cuts)]
    shown += rng.sample(bait, at.bait)
    rng.shuffle(shown)
    return question, shown


def hide_one(world: World, at: Step, asked: list[str], rng: Random) -> tuple[Puzzle, str]:
    """A topic this run has not had, and the answer of it to find."""
    puzzle = rng.choice([p for p in world.puzzles if p.topic not in asked] or world.puzzles)
    return puzzle, rng.choice(_known(puzzle.names, at.level))


def draw_look(
    looks: Sequence[Look], kind: Literal["colour", "skin"], used: Sequence[int], rng: Random
) -> tuple[int, Look]:
    fresh = [(i, look) for i, look in enumerate(looks) if i not in used]
    preferred = [pair for pair in fresh if pair[1].kind == kind]
    return rng.choice(preferred or fresh)


def found(guesses: int) -> int:
    """The worth of a secret found with this many guesses."""
    return TOP - GUESS_COST * (guesses - 1)


def guess(fame: float) -> float:
    """Our starting guess of how often an answer is picked when shown: 4% to 60%."""
    return 0.04 * 15**fame


def rate(guessed: float, picks: float, shown: float) -> float:
    return (picks + SEEN_BEFORE * guessed) / (shown + SEEN_BEFORE)


def worth(rates: dict[str, float]) -> dict[str, int]:
    """Points per answer: the one most people pick gives BOTTOM, the rarest on screen TOP."""
    logs = {a: math.log(r) for a, r in rates.items()}
    low, high = min(logs.values()), max(logs.values())
    span = (high - low) or 1
    return {
        a: round((BOTTOM + (TOP - BOTTOM) * (high - v) / span) / 10) * 10 for a, v in logs.items()
    }


def hidden(rates: dict[str, float], picks: list[str]) -> int:
    """The worth of hiding in the flock: how many of its three favourites were found."""
    order = sorted(rates, key=lambda a: -rates[a])
    hits = HIDE_HIT * sum(pick in order[:3] for pick in picks)
    return hits + HIDE_FIRST * (picks[:1] == order[:1])


def flick(aim: float, ms: float, seconds: int) -> int:
    """The hand part of a pick: how close to the centre and how fast."""
    left = max(0.0, 1 - ms / (seconds * 1000))
    return round((AIM * aim + SPEED * left) / 10) * 10


def perfect(mode: Mode) -> int:
    """The most a run can score: the last call counts twice."""
    return TOP * len(SKILLS) if mode == "skills" else BEST_CALL * (len(STEPS[mode]) + 1)


def rating(share: float) -> float:
    """How well a run was played, on the scale of the ladders."""
    return 600 + 1400 * share
