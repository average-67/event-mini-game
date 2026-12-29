"""One SQLite file: players, runs and what the crowd picked."""

import json
import sqlite3
import threading
from contextlib import contextmanager
from typing import TYPE_CHECKING, Any

from offmeta.game import FADE, RATED, START_RATING

if TYPE_CHECKING:
    from collections.abc import Generator, Iterable
    from pathlib import Path

SCHEMA = """
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS standing (
  player TEXT, world TEXT, rating REAL NOT NULL, games INTEGER NOT NULL,
  PRIMARY KEY (player, world));
CREATE TABLE IF NOT EXISTS run (
  id TEXT PRIMARY KEY, player TEXT NOT NULL, name TEXT NOT NULL, mode TEXT NOT NULL,
  world TEXT NOT NULL, day TEXT NOT NULL, started REAL NOT NULL, state TEXT NOT NULL,
  score INTEGER, rating REAL);
CREATE INDEX IF NOT EXISTS run_board ON run (mode, day, score);
CREATE INDEX IF NOT EXISTS run_player ON run (player, mode, day);
CREATE TABLE IF NOT EXISTS crowd (
  world TEXT, topic TEXT, answer TEXT, shown REAL NOT NULL, picks REAL NOT NULL,
  shown_n INTEGER NOT NULL, picks_n INTEGER NOT NULL, touched REAL NOT NULL,
  PRIMARY KEY (world, topic, answer));
CREATE TABLE IF NOT EXISTS wish (
  world TEXT, topic TEXT, word TEXT, times INTEGER NOT NULL, PRIMARY KEY (world, topic, word));
"""


class Store:
    def __init__(self, path: Path | str) -> None:
        self._db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self._db.row_factory = sqlite3.Row
        self._db.executescript(SCHEMA)
        self._lock = threading.RLock()

    @contextmanager
    def transaction(self) -> Generator[None]:
        """One writer at a time: a run is read, changed and saved as one step."""
        with self._lock:
            self._db.execute("BEGIN IMMEDIATE")
            try:
                yield
            except BaseException:
                self._db.execute("ROLLBACK")
                raise
            self._db.execute("COMMIT")

    def _all(self, sql: str, *args: object) -> list[dict[str, Any]]:
        with self._lock:
            return [dict(row) for row in self._db.execute(sql, args)]

    def _one(self, sql: str, *args: object) -> dict[str, Any] | None:
        return next(iter(self._all(sql, *args)), None)

    def standing(self, player: str, world: str) -> tuple[float, int]:
        """The rating of a player in one world and the rated games behind it."""
        sql = "SELECT rating, games FROM standing WHERE player = ? AND world = ?"
        row = self._one(sql, player, world)
        return (row["rating"], row["games"]) if row else (START_RATING, 0)

    def save_standing(self, player: str, world: str, rating: float, games: int) -> None:
        sql = "INSERT OR REPLACE INTO standing VALUES (?, ?, ?, ?)"
        self._all(sql, player, world, rating, games)

    def run(self, run: str) -> dict[str, Any] | None:
        row = self._one("SELECT * FROM run WHERE id = ?", run)
        return row and row | {"state": json.loads(row["state"])}

    def add_run(self, row: dict[str, Any]) -> None:
        sql = """INSERT INTO run VALUES
          (:id, :player, :name, :mode, :world, :day, :started, :state, NULL, NULL)"""
        with self._lock:
            self._db.execute(sql, row | {"state": json.dumps(row["state"])})

    def save_run(
        self, run: str, state: dict[str, Any], score: int | None = None, rating: float | None = None
    ) -> None:
        sql = """UPDATE run SET state = ?, score = COALESCE(?, score), rating = COALESCE(?, rating)
          WHERE id = ?"""
        self._all(sql, json.dumps(state), score, rating, run)

    def daily(self, player: str, day: str) -> dict[str, Any] | None:
        sql = "SELECT id, score FROM run WHERE player = ? AND mode = 'daily' AND day = ?"
        return self._one(sql, player, day)

    def drop_run(self, run: str) -> None:
        self._all("DELETE FROM run WHERE id = ?", run)

    def left(self, player: str, day: str) -> list[dict[str, Any]]:
        """Rated runs nobody finished. The daily of this day can go on, so it is not one of them."""
        rows = self._all("SELECT * FROM run WHERE player = ? AND score IS NULL", player)
        rows = [r for r in rows if r["mode"] in RATED and (r["mode"], r["day"]) != ("daily", day)]
        return [row | {"state": json.loads(row["state"])} for row in rows]

    def wish(self, world: str, topic: str, word: str) -> None:
        """A typed word that is on no list: the ones many players miss belong in the bank."""
        sql = "INSERT INTO wish VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET times = times + 1"
        self._all(sql, world, topic, word)

    def crowd(self, world: str, topic: str) -> dict[str, dict[str, Any]]:
        rows = self._all("SELECT * FROM crowd WHERE world = ? AND topic = ?", world, topic)
        return {row["answer"]: row for row in rows}

    def showed(
        self, world: str, topic: str, answers: Iterable[str], picked: list[str], now: float
    ) -> None:
        """Count one look at these answers and the picks among them."""
        sql = f"""INSERT INTO crowd VALUES (?1, ?2, ?3, 1, ?4, 1, ?4, ?5) ON CONFLICT DO UPDATE SET
          shown = shown * {FADE} + 1, picks = picks * {FADE} + ?4,
          shown_n = shown_n + 1, picks_n = picks_n + ?4, touched = ?5"""  # noqa: S608
        for answer in answers:
            self._all(sql, world, topic, answer, int(answer in picked), now)

    def busiest(self, world: str | None, looks: int) -> list[dict[str, Any]]:
        sql = "SELECT * FROM crowd WHERE shown_n >= ?1 AND (?2 IS NULL OR world = ?2)"
        return self._all(sql, looks, world)

    def board(
        self, mode: str, world: str | None, day: str | None, top: int
    ) -> list[dict[str, Any]]:
        """The best run of each player. The player id is a secret of its browser: never sent."""
        sql = """SELECT id, name, world, MAX(score) AS score, rating FROM run
          WHERE mode = ?1 AND score IS NOT NULL
            AND (?2 IS NULL OR world = ?2) AND (?3 IS NULL OR day = ?3)
          GROUP BY player ORDER BY score DESC, started LIMIT ?4"""
        return self._all(sql, mode, world, day, top)

    def place(self, mode: str, day: str, score: int) -> tuple[int, int]:
        """Where a score stands among today's runs of the mode: (place, runs)."""
        sql = """SELECT COUNT(*) AS runs, COALESCE(SUM(score > ?3), 0) AS better FROM run
          WHERE mode = ?1 AND day = ?2 AND score IS NOT NULL"""
        row = self._all(sql, mode, day, score)[0]
        return row["better"] + 1, row["runs"]

    def latest(self) -> list[dict[str, Any]]:
        return self._all(
            """SELECT id, name, mode, world, score FROM run
            WHERE score IS NOT NULL AND mode != 'duel' ORDER BY started DESC LIMIT 6"""
        )

    def totals(self) -> dict[str, Any]:
        sql = """SELECT (SELECT COUNT(*) FROM run WHERE score IS NOT NULL) AS runs,
          (SELECT COALESCE(SUM(picks_n), 0) FROM crowd) AS picks"""
        return self._all(sql)[0]
