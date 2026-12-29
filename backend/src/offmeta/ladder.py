"""The ranks of a world. A pack can bring its own ladder, so a player climbs the one they know."""

from dataclasses import dataclass
from functools import cached_property
from typing import Any

LOW, HIGH = 700, 1700  # the ratings the ladder covers: below is its first step, above its last
ROMAN = ("I", "II", "III", "IV", "V", "VI")


@dataclass(frozen=True)
class Rank:
    name: str
    tint: str  # the colour of its emblem


@dataclass(frozen=True)
class Step:
    rank: int
    name: str
    floor: float


@dataclass(frozen=True)
class Ladder:
    ranks: tuple[Rank, ...]
    divisions: int = 1
    down: bool = False  # the best division is I, not the last one
    roman: bool = True
    open_top: int = 1  # ranks at the top without divisions
    unit: str = ""  # what the points in a division are called; empty: a percentage
    unranked: str = "Unranked"

    @classmethod
    def of(cls, raw: dict[str, Any]) -> Ladder:
        ranks = tuple(Rank(name, tint) for name, tint in raw["ranks"])
        return cls(ranks, **{key: value for key, value in raw.items() if key != "ranks"})

    @cached_property
    def steps(self) -> tuple[Step, ...]:
        """Every rank is as wide as the others, and its divisions share it."""
        wide = (HIGH - LOW) / len(self.ranks)
        found = []
        for at, rank in enumerate(self.ranks):
            parts = 1 if at >= len(self.ranks) - self.open_top else self.divisions
            for i in range(parts):
                n = parts - i if self.down else i + 1
                label = (
                    f"{rank.name} {ROMAN[n - 1] if self.roman else n}" if parts > 1 else rank.name
                )
                found.append(Step(at, label, LOW + wide * (at + i / parts)))
        return tuple(found)

    def standing(self, rating: float) -> dict[str, Any]:
        """Where a rating stands: the rank, its division and the points to the next one."""
        at = max(sum(rating >= step.floor for step in self.steps) - 1, 0)
        step, after = self.steps[at], self.steps[at + 1 :]
        wide = (after[0].floor if after else HIGH) - step.floor
        points = max(0, int(100 * (rating - step.floor) / wide))  # the last step has no end
        return {
            "rating": round(rating),
            "step": at,
            "rank": step.rank,
            "name": step.name,
            "points": points,
            "next": after[0].name if after else None,
        }


OURS = Ladder(
    (
        Rank("Flock", "#c9c4bb"),
        Rank("Stray", "#a89f93"),
        Rank("Drifter", "#8fa3bf"),
        Rank("Maverick", "#c98a5e"),
        Rank("Outlaw", "#a07bd1"),
        Rank("Black sheep", "#6d6788"),
        Rank("Offmeta", "#ffd76a"),
    )
)
