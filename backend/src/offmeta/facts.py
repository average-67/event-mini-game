"""Questions from tables of facts: rows of answers, each with tags that say what is true of it.
"A map" becomes "A map with three sites", then "A map with three sites added in 2023"."""

from dataclasses import dataclass, replace
from itertools import combinations
from random import Random
from typing import Any

PER_LEVEL = 200
LEVELS = 5
MIN = 4  # right answers and wolves a question needs at least


@dataclass(frozen=True)
class Asked:
    topic: str
    family: str
    text: str
    level: int
    valid: tuple[str, ...]
    bait: tuple[str, ...]
    hard: float = 0  # its place among all questions: 0 is the easiest, 1 the hardest


@dataclass(frozen=True)
class Fact:
    id: str
    group: str  # facts of one group are never asked together: a region and another region
    words: str
    level: int


class Table:
    """One topic of a pack. `rows` has a line for each answer, the best known first:
    `Name | tag tag tag`. `?tag` says that nobody is sure: the answer is then left out of questions
    about it, as a right one and as a wolf. `facts` has the groups with the words and the level:
    `region.north = ["from the north", 2]`."""

    def __init__(self, raw: dict[str, Any]) -> None:
        self.ask: str = raw["ask"]
        self.facts = [
            Fact(key, group, words, level)
            for group, facts in raw.get("facts", {}).items()
            for key, (words, level) in facts.items()
        ]
        self.level: int = raw.get("level", 1)  # of the question without a fact
        self.secret: bool = raw.get("secret", False)  # one of its answers can be the hidden one
        self.bait: list[str] = raw.get("bait", [])
        self.alias: dict[str, str] = raw.get("alias", {})
        self.rows: dict[str, set[str]] = {}
        self.unsure: dict[str, set[str]] = {}
        known = {fact.id for fact in self.facts}
        if len(known) < len(self.facts):
            msg = f"{self.ask}: a tag stands in two groups"
            raise ValueError(msg)
        for line in raw["rows"].strip().splitlines():
            name, _, tags = (part.strip() for part in line.partition("|"))
            words = set(tags.split())
            unsure = {word[1:] for word in words if word.startswith("?")}
            sure = {word for word in words if not word.startswith("?")}
            if name in self.rows or (sure | unsure) - known:
                msg = f"{self.ask}: {name} is there twice or has an unknown tag"
                raise ValueError(msg)
            self.rows[name], self.unsure[name] = sure, unsure
        if clash := set(self.bait) & set(self.rows) or set(self.alias.values()) - set(self.rows):
            msg = f"{self.ask}: {clash} cannot be a wolf or an alias"
            raise ValueError(msg)

    def fame(self) -> dict[str, float]:
        last = max(len(self.rows) - 1, 1)
        return {name: 1 - i / last for i, name in enumerate(self.rows)}

    def questions(self) -> list[tuple[float, Asked]]:
        """Every question the table can ask, with how hard it is."""
        fame, found = self.fame(), []
        if len(self.bait) >= MIN:
            found.append((self.level - 1.0, self._asked("", [], list(self.rows), self.bait)))
        single = [(fact,) for fact in self.facts]
        for facts in (*single, *combinations(self.facts, 2)):
            if len({fact.group for fact in facts}) < len(facts):
                continue
            hits = {
                name: sum(f.id in tags for f in facts)
                for name, tags in self.rows.items()
                if not any(f.id in self.unsure[name] for f in facts)
            }
            valid = [name for name, n in hits.items() if n == len(facts)]
            # half right is the better wolf
            near = [name for name, n in hits.items() if 0 < n < len(facts)]
            bait = near if len(near) >= MIN else [n for n in hits if n not in valid]
            implied = len(facts) > 1 and any(
                len(valid) == sum(f.id in tags for tags in self.rows.values()) for f in facts
            )  # the second fact changes nothing: every answer has it anyway
            if len(valid) < MIN or len(bait) < MIN or implied:
                continue
            known = sum(sorted((fame[name] for name in valid), reverse=True)[:MIN]) / MIN
            hard = max(f.level for f in facts) + 1.2 * (len(facts) - 1) + (1 - known)
            family = "+".join(f.group for f in facts)
            found.append((hard, self._asked(family, [f.words for f in facts], valid, bait)))
        return found

    def _asked(self, family: str, words: list[str], valid: list[str], bait: list[str]) -> Asked:
        words = sorted(words, key=_is_clause)  # "from the north that can fly", not the other way
        same = len(words) > 1 and (
            _is_clause(words[0]) or words[0].split()[0] == words[1].split()[0]
        )
        text = " ".join([self.ask, (" and " if same else " ").join(words)]).strip()
        text = text[0].upper() + text[1:]
        return Asked(self.ask, f"{self.ask}:{family}", text, 1, tuple(valid), tuple(bait))


def _is_clause(words: str) -> bool:
    return words.split(maxsplit=1)[0] in {"that", "which", "who", "you", "whose", "where"}


def pick(tables: list[Table], seed: str) -> list[Asked]:
    """PER_LEVEL questions for each level: all the plain ones, and a fair share of each table."""
    rng = Random(seed)  # noqa: S311 - a pack gives the same questions every time
    piles = []
    for table in tables:
        pile = table.questions()
        rng.shuffle(pile)
        pile.sort(key=lambda x: x[1].family.count("+"))  # plain ones first
        piles.append(pile)
    chosen: list[tuple[float, Asked]] = []
    while len(chosen) < PER_LEVEL * LEVELS and any(piles):
        chosen += [pile.pop(0) for pile in piles if pile]
    chosen = sorted(chosen[: PER_LEVEL * LEVELS], key=lambda x: x[0])
    size = len(chosen) / LEVELS
    return [
        replace(q, level=1 + int(i / size), hard=i / len(chosen)) for i, (_, q) in enumerate(chosen)
    ]
