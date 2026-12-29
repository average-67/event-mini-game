"""The rules of the game: which calls a run asks, what a pick is worth, ratings and ranks.
Pure functions, no database and no clock."""

import itertools
import math
from dataclasses import dataclass, replace
from typing import TYPE_CHECKING, Literal

from offmeta.bank import LEVELS, Puzzle, Question, World, shelves

if TYPE_CHECKING:
    from collections.abc import Sequence
    from random import Random

type Kind = Literal["shoot", "type", "hunt", "hide", "take", "secret"]
type Mode = Literal["mix", "daily", "type", "climb", "secret", "hunt", "hide", "survival", "duel"]
RATED: tuple[Mode, ...] = ("mix", "daily", "type", "climb", "secret")  # the others are practice


@dataclass(frozen=True)
class Step:
    kind: Kind
    level: int
    valid: int  # right answers on the screen
    bait: int
    seconds: int
    need: int = 1  # answers to type, wolves to find or favourites to hide in
    line: int = 0  # survival: a call worth less costs a life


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
HUNT = (
    Step("hunt", 1, 4, 2, 10, need=2),
    Step("hunt", 2, 4, 3, 11, need=3),
    Step("hunt", 3, 4, 3, 11, need=3),
    Step("hunt", 4, 4, 4, 12, need=4),
    Step("hunt", 4, 4, 4, 12, need=4),
    Step("hunt", 5, 4, 5, 14, need=5),
)
HIDE = tuple(Step("hide", level, 6, 0, 13 - level, need=3) for level in (1, 1, 2, 2, 3, 3))
SECRET = (
    Step("secret", 1, 0, 0, 45, need=6),
    Step("secret", 3, 0, 0, 50, need=6),
    Step("secret", 5, 0, 0, 55, need=6),
)
STEPS: dict[Mode, tuple[Step, ...]] = {
    "mix": MIX,
    "daily": MIX,
    "type": TYPE,
    "climb": CLIMB,
    "secret": SECRET,
    "hunt": HUNT,
    "hide": HIDE,
    "duel": tuple(CLIMB[i] for i in (0, 0, 2, 2, 4, 4)),  # in pairs: each side is the sheep once
}
LIVES = 3
KNOWN = 8  # answers a warm-up can always show, however short the list
SURVIVAL_MAX = 20  # a session stays under three minutes
LINE_FIRST, LINE_STEP, LINE_TOP = 150, 50, 800  # what a survival call must be worth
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

START_RATING = 1000


def step(mode: Mode, number: int) -> Step | None:
    """The call at this place of a run (0 is the first), None after the last one."""
    if mode != "survival":
        return STEPS[mode][number] if number < len(STEPS[mode]) else None
    if number >= SURVIVAL_MAX:
        return None
    line = min(LINE_TOP, LINE_FIRST + LINE_STEP * number)
    if number % 3 == 2:  # noqa: PLR2004 - every third call is a hunt
        wolves = 3 + number // 8
        return Step("hunt", min(5, 1 + number // 3), 4, wolves, 12, need=wolves, line=line)
    base = CLIMB[min(number // 2, len(CLIMB) - 1)]
    return replace(base, seconds=max(7, 13 - number // 3), line=line)


def is_double(mode: Mode, number: int) -> bool:
    """The last call of a run counts twice. In a duel only one side would profit from it."""
    return mode not in ("survival", "duel") and step(mode, number + 1) is None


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


def perfect(mode: Mode, calls: int) -> int:
    return BEST_CALL * (calls + (mode != "survival"))


def new_rating(rating: float, games: int, share: float) -> float:
    """The rating moves towards how well this run was played, in big steps at first."""
    played = 600 + 1400 * share
    pull = 0.5 if games == 0 else 0.3 if games < 3 else 0.15  # noqa: PLR2004
    return rating + pull * (played - rating)
