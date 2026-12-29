"""The question bank: topics with answers in `worlds/*.toml`, turned into questions by rules that
code can check ("starts with S", "that can fly"), so no question can have a wrong answer key.
`OFFMETA_PACKS` names a folder with other packs, which may be tables of facts, see `facts.py`."""

import os
import tomllib
from collections import Counter, defaultdict
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from difflib import get_close_matches
from functools import cache
from itertools import combinations, pairwise
from pathlib import Path
from string import ascii_uppercase

from offmeta import facts
from offmeta.ladder import OURS, Ladder
from offmeta.looks import Look

WORLDS = Path(__file__).parent / "worlds"
ORDER = ("lanes", "site")
MIN_VALID = 4  # answers on the screen need room to differ
MIN_BAIT = 4
VOWELS = "AEIOU"
COMMON = "AEIORSTN"
SHORT = 6  # up to here a length rule asks for short answers, above it for long ones
LEVELS = facts.LEVELS
PLAIN = ("words", "start")  # the only rules for a funny topic: nobody counts letters in a joke
CLOSE = 0.84  # how alike a typed word and an answer must be to count as a typo
NO_TYPO = 5  # shorter words are too close to each other: "fog" is not "frog"
ALSO = 0.25  # how well known an answer of the wider list is, until players show it
CLUES = 6  # what one guess can say about the hidden answer
ARTICLES = ("the ", "a ", "an ", "my ")


@dataclass(frozen=True)
class Question:
    world: str
    topic: str
    family: str  # the sort of rule, so a run mixes them
    text: str
    level: int  # 1 is the easiest, LEVELS the hardest
    valid: tuple[str, ...]  # the most obvious answer first
    bait: tuple[str, ...]
    typed: tuple[str, ...]  # what counts when it is typed; empty: the lists are too short for it
    hard: float  # 0 is the easiest of its world, 1 the hardest


@dataclass(frozen=True)
class Take:
    ask: str
    a: str
    b: str
    lean: int  # our guess of how many of 100 players take a


@dataclass(frozen=True)
class Puzzle:
    """A topic with a hidden answer: what is true of each answer, and what nobody is sure of."""

    topic: str
    names: tuple[str, ...]  # what can be hidden, the best known first
    true: dict[str, frozenset[str]]
    unsure: dict[str, frozenset[str]]

    def clues(self, guess: str, secret: str) -> list[tuple[str, bool]]:
        """What is true of the guess, and whether it is true of the secret too. The clues that
        rule out the most come first."""
        count = Counter(words for facts in self.true.values() for words in facts)
        sure = self.true[guess] - self.unsure.get(secret, frozenset())
        shared = sorted(sure & self.true[secret], key=lambda w: (count[w], w))
        other = sorted(sure - self.true[secret], key=lambda w: (-count[w], w))
        room = max(CLUES - len(other), CLUES - 2)  # at least two that do not fit, if there are any
        return [(w, True) for w in shared[:room]] + [
            (w, False) for w in other[: CLUES - min(len(shared), room)]
        ]


@dataclass(frozen=True)
class World:
    id: str
    name: str
    blurb: str
    teams: tuple[str, ...]
    questions: tuple[Question, ...]
    takes: tuple[Take, ...]
    # by topic, then answer: 1 is the first answer people say, 0 the last
    fame: dict[str, dict[str, float]]
    alias: dict[str, dict[str, str]]  # by topic: how players shorten an answer
    ladder: Ladder
    puzzles: tuple[Puzzle, ...]
    looks: tuple[Look, ...]


def _split(text: str) -> list[str]:
    return [part.strip() for part in text.split(",")]


def letters(answer: str) -> str:
    return "".join(c for c in answer.upper() if c.isalnum())


def _key(text: str) -> str:
    text = text.lower().strip()
    for article in ARTICLES:
        text = text.removeprefix(article)
    key = letters(text)
    return key[:-1] if len(key) > NO_TYPO and key.endswith("S") else key


type Index = dict[str, list[str]]


@cache
def index(world: str, topic: str) -> tuple[Index, Index]:
    """The answers of a topic by their exact letters and by their loose key."""
    exact: Index = defaultdict(list)
    loose: Index = defaultdict(list)
    for answer in worlds()[world].fame[topic]:
        exact[letters(answer)].append(answer)
        loose[_key(answer)].append(answer)
    for short, answer in worlds()[world].alias.get(topic, {}).items():
        exact[letters(short)].append(answer)
    return dict(exact), dict(loose)


def match(world: str, topic: str, text: str, valid: Sequence[str] = ()) -> str | None:
    """The answer a player means: case, spaces, a plural and one typo do not matter. If two
    answers are that close, the exact spelling wins, then the `valid` one."""
    exact, loose = index(world, topic)
    typed = _key(text)
    found = exact.get(letters(text)) or loose.get(typed)
    if not found and len(typed) >= NO_TYPO:
        near = get_close_matches(typed, [k for k in loose if len(k) >= NO_TYPO], 1, CLOSE)
        found = loose[near[0]] if near else None
    return next((a for a in found if a in valid), found[0]) if found else None


def _size(answer: str) -> int:
    return len(letters(answer))


def _doubled(answer: str) -> bool:
    return any(x == y and x.isalpha() for x, y in pairwise(answer))


type Rule = tuple[str, str, int, Callable[[str], bool]]


def _rules() -> list[Rule]:
    """What a question can add to its topic: the words, how hard it is and the check."""
    rules: list[Rule] = [
        ("words", "made of two words or more", 3, lambda a: " " in a or "-" in a),
        ("start", "that starts with a vowel", 3, lambda a: letters(a)[0] in VOWELS),
        ("end", "that ends with a vowel", 4, lambda a: letters(a)[-1] in VOWELS),
        ("double", "with a double letter", 5, _doubled),
    ]
    for c in ascii_uppercase:
        rules += [
            ("start", f"that starts with {c}", 3, lambda a, c=c: letters(a).startswith(c)),
            ("end", f"that ends with {c}", 4, lambda a, c=c: letters(a).endswith(c)),
            ("letter", f"with the letter {c} in it", 4, lambda a, c=c: c in letters(a)),
        ]
    rules += [
        ("without", f"without the letter {c}", 5, lambda a, c=c: c not in letters(a))
        for c in COMMON
    ]
    rules += [
        ("both", f"with both {x} and {y} in it", 6, lambda a, p={x, y}: p <= set(letters(a)))
        for x, y in combinations(COMMON, 2)
    ]
    for n in range(4, 11):
        rules.append(("length", f"with exactly {n} letters", 5, lambda a, n=n: _size(a) == n))
        if n <= SHORT:
            rules.append(("length", f"with {n} letters or fewer", 5, lambda a, n=n: _size(a) <= n))
        else:
            rules.append(("length", f"with {n} letters or more", 5, lambda a, n=n: _size(a) >= n))
    return rules


def _join(ask: str, kind: str, words: str = "") -> str:
    if kind.startswith("="):
        ask, kind = kind[1:], ""
    text = " ".join([ask, ", ".join(e for e in (kind, words) if e)]).strip()
    return text[0].upper() + text[1:]


def _questions(world: str, topic: dict, rules: list[Rule]) -> list[Question]:
    ask, bait = topic["ask"], _split(topic["bait"])
    kinds = {kind: _split(answers) for kind, answers in topic["kinds"].items()}
    # every part of the topic starts with its obvious answers: read the parts side by side
    ranked = sorted((i / len(a), x) for a in kinds.values() for i, x in enumerate(a))
    everything = [x for _, x in ranked]
    named = [k for k in kinds if k]

    pools = [("", everything, bait, 1)]
    # answers of "" may belong to a kind too, so only the other named kinds can be its bait
    pools += [
        (k, kinds[k], [x for o in named if o != k for x in kinds[o]] + bait, 2) for k in named
    ]

    funny, also = topic.get("funny", False), _split(topic["also"]) if "also" in topic else []
    found = []
    for kind, answers, wrong, level in pools:
        found.append(
            Question(
                world,
                ask,
                "open",
                _join(ask, kind),
                level,
                tuple(answers),
                tuple(wrong),
                # nobody said which part of the topic the wider list belongs to
                (*answers, *also) if also and not kind else (),
                (level - 1) / LEVELS,
            )
        )
        for family, words, hard, ok in rules:
            if funny and family not in PLAIN:
                continue
            valid = [a for a in answers if ok(a)]
            # the same topic, but the rule is broken: these catch who does not read to the end
            broken = [a for a in answers if not ok(a)]
            if len(valid) >= MIN_VALID and len(broken) >= MIN_BAIT:
                text = _join(ask, kind, words)
                hardness = min(LEVELS, hard + bool(kind))
                found.append(
                    Question(
                        world,
                        ask,
                        family,
                        text,
                        hardness,
                        tuple(valid),
                        tuple(broken),
                        (*valid, *filter(ok, also)) if also and not kind else (),
                        (hardness - 1) / LEVELS,
                    )
                )
    return [q for q in found if len(q.valid) >= MIN_VALID and len(q.bait) >= MIN_BAIT]


def _spelled(topic: dict, rules: list[Rule]) -> Puzzle:
    """In a plain list only the letters say something about an answer."""
    ranked = sorted(
        (i / len(a), x) for a in map(_split, topic["kinds"].values()) for i, x in enumerate(a)
    )
    names = tuple(x for _, x in ranked)
    known = (*names, *(_split(topic["also"]) if "also" in topic else ()))
    checks = [(words, ok) for family, words, _, ok in rules if family not in ("without", "both")]
    true = {a: frozenset(words for words, ok in checks if ok(a)) for a in known}
    return Puzzle(topic["ask"], names, true, {})


def _told(table: facts.Table) -> Puzzle:
    words = {fact.id: fact.words for fact in table.facts}
    true, unsure = (
        {name: frozenset(words[tag] for tag in tags) for name, tags in rows.items()}
        for rows in (table.rows, table.unsure)
    )
    return Puzzle(table.ask, tuple(table.rows), true, unsure)


def packs() -> Path:
    return Path(os.environ.get("OFFMETA_PACKS") or WORLDS)


def art(world: str) -> dict[str, str]:
    """The pictures a pack brings for a world, by name: `card`, `back` or a mode."""
    return {p.stem: f"/art/{world}/{p.name}" for p in sorted((packs() / "art" / world).glob("*.*"))}


def icons(world: str) -> list[str]:
    """The answers a pack has a small picture for, by their letters."""
    return sorted(p.stem for p in (packs() / "art" / world / "icons").glob("*.webp"))


@cache
def worlds() -> dict[str, World]:
    rules = _rules()
    loaded = {}
    for name in ORDER:
        raw = tomllib.loads((packs() / f"{name}.toml").read_text(encoding="utf-8"))
        fame: dict[str, dict[str, float]] = defaultdict(dict)
        questions = []
        tables = [facts.Table(table) for table in raw.get("table", [])]
        questions += [
            Question(name, q.topic, q.family, q.text, q.level, q.valid, q.bait, q.valid, q.hard)
            for q in facts.pick(tables, name)
        ]
        for topic in raw.get("topic", []):
            for answers in map(_split, topic["kinds"].values()):
                last = max(len(answers) - 1, 1)
                fame[topic["ask"]] |= {a: 1 - i / last for i, a in enumerate(answers)}
            if "also" in topic:
                fame[topic["ask"]] |= dict.fromkeys(_split(topic["also"]), ALSO)
            questions += _questions(name, topic, rules)
        about = raw["name"], raw["blurb"]
        takes = tuple(Take(**take) for take in raw["take"])
        fame |= {table.ask: table.fame() for table in tables}
        alias = {table.ask: table.alias for table in tables}
        ladder = Ladder.of(raw["ladder"]) if "ladder" in raw else OURS
        plain = [t for t in raw.get("topic", []) if not t.get("funny")]
        puzzles = (
            *(_told(table) for table in tables if table.secret),
            *(_spelled(topic, rules) for topic in plain),
        )
        looks = tuple(
            Look(
                look["name"],
                look.get("colour", ""),
                tuple(look.get("others", ())),
                look.get("file", ""),
                tuple(look.get("rows", "").strip().splitlines()),
                look.get("ask", ""),
            )
            for look in raw.get("look", [])
        )
        loaded[name] = World(
            name,
            *about,
            tuple(raw.get("teams", ())),
            tuple(questions),
            takes,
            dict(fame),
            alias,
            ladder,
            puzzles,
            looks,
        )
    return loaded


@cache
def shelves(world: str) -> dict[int, dict[str, list[Question]]]:
    """The questions of a world by level, then by family."""
    found: dict[int, dict[str, list[Question]]] = defaultdict(lambda: defaultdict(list))
    for q in worlds()[world].questions:
        found[q.level][q.family].append(q)
    return found
