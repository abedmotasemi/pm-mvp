import json
import os
import sqlite3
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from pathlib import Path

DB_PATH = Path(os.getenv("PM_DB_PATH", "/app/data/pm.sqlite3"))

DEFAULT_BOARD = {
    "columns": [
        {"id": "col-backlog", "title": "Backlog", "cardIds": ["card-1", "card-2"]},
        {"id": "col-discovery", "title": "Discovery", "cardIds": ["card-3"]},
        {
            "id": "col-progress",
            "title": "In Progress",
            "cardIds": ["card-4", "card-5"],
        },
        {"id": "col-review", "title": "Review", "cardIds": ["card-6"]},
        {"id": "col-done", "title": "Done", "cardIds": ["card-7", "card-8"]},
    ],
    "cards": {
        "card-1": {
            "id": "card-1",
            "title": "Align roadmap themes",
            "details": "Draft quarterly themes with impact statements and metrics.",
        },
        "card-2": {
            "id": "card-2",
            "title": "Gather customer signals",
            "details": "Review support tags, sales notes, and churn feedback.",
        },
        "card-3": {
            "id": "card-3",
            "title": "Prototype analytics view",
            "details": "Sketch initial dashboard layout and key drill-downs.",
        },
        "card-4": {
            "id": "card-4",
            "title": "Refine status language",
            "details": "Standardize column labels and tone across the board.",
        },
        "card-5": {
            "id": "card-5",
            "title": "Design card layout",
            "details": "Add hierarchy and spacing for scanning dense lists.",
        },
        "card-6": {
            "id": "card-6",
            "title": "QA micro-interactions",
            "details": "Verify hover, focus, and loading states.",
        },
        "card-7": {
            "id": "card-7",
            "title": "Ship marketing page",
            "details": "Final copy approved and asset pack delivered.",
        },
        "card-8": {
            "id": "card-8",
            "title": "Close onboarding sprint",
            "details": "Document release notes and share internally.",
        },
    },
}


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS boards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  board_json TEXT NOT NULL,
  board_version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_boards_user_id ON boards(user_id);
"""


def set_db_path(path: str | Path) -> None:
    global DB_PATH
    DB_PATH = Path(path)


def get_db_path() -> Path:
    return DB_PATH


class BoardConflictError(Exception):
    pass


@contextmanager
def _transaction() -> Iterator[sqlite3.Connection]:
    """Run a write transaction: commit on success, roll back on error, always close."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        with conn:
            conn.execute("BEGIN IMMEDIATE")
            yield conn
    finally:
        conn.close()


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    try:
        conn.executescript(SCHEMA_SQL)
    finally:
        conn.close()


def reset_db_for_tests() -> None:
    if DB_PATH.exists():
        DB_PATH.unlink()
    init_db()


def _load_board_row(conn: sqlite3.Connection, username: str) -> sqlite3.Row:
    conn.execute("INSERT OR IGNORE INTO users (username) VALUES (?)", (username,))
    conn.execute(
        "INSERT OR IGNORE INTO boards (user_id, board_json) "
        "SELECT id, ? FROM users WHERE username = ?",
        (json.dumps(DEFAULT_BOARD), username),
    )
    return conn.execute(
        "SELECT boards.id, board_json, board_version FROM boards "
        "JOIN users ON users.id = boards.user_id WHERE username = ?",
        (username,),
    ).fetchone()


def get_or_create_board(username: str) -> dict:
    with _transaction() as conn:
        row = _load_board_row(conn, username)
    return {**json.loads(row["board_json"]), "version": row["board_version"]}


def update_board(
    username: str,
    change: Callable[[dict], dict],
    expected_version: int | None = None,
) -> dict:
    """Apply change to the current board atomically and return the saved board.

    Raises BoardConflictError if expected_version is given and is not current.
    """
    with _transaction() as conn:
        row = _load_board_row(conn, username)
        if expected_version is not None and expected_version != row["board_version"]:
            raise BoardConflictError("The board was changed elsewhere")

        board = change(json.loads(row["board_json"]))
        version = row["board_version"] + 1
        conn.execute(
            "UPDATE boards SET board_json = ?, board_version = ?, "
            "updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?",
            (json.dumps(board), version, row["id"]),
        )
    return {**board, "version": version}
