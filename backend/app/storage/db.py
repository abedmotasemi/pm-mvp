"""SQLite connections, and the migrations that create and upgrade the schema."""

import json
import os
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from backend.app.board_content import sample_board, with_card_defaults
from backend.app.security import hash_password

DB_PATH = Path(os.getenv("PM_DB_PATH", "/app/data/pm.sqlite3"))

NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')"


def set_db_path(path: str | Path) -> None:
    global DB_PATH
    DB_PATH = Path(path)


def get_db_path() -> Path:
    return DB_PATH


@contextmanager
def read() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        yield conn
    finally:
        conn.close()


@contextmanager
def transaction() -> Iterator[sqlite3.Connection]:
    """A write transaction: commits on success and rolls back on error."""
    with read() as conn, conn:
        conn.execute("BEGIN IMMEDIATE")
        yield conn


def init_db() -> None:
    """Create the database, or upgrade it to the latest schema."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with transaction() as conn:
        version = conn.execute("PRAGMA user_version").fetchone()[0]
        for migrate in MIGRATIONS[version:]:
            migrate(conn)
        conn.execute(f"PRAGMA user_version = {len(MIGRATIONS)}")


def _run(conn: sqlite3.Connection, script: str) -> None:
    # Unlike executescript, this stays inside the current transaction.
    for statement in script.split(";"):
        conn.execute(statement)


def _create_mvp_tables(conn: sqlite3.Connection) -> None:
    """The first release. Its databases have these tables but no user_version."""
    _run(
        conn,
        f"""
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL DEFAULT ({NOW}),
          updated_at TEXT NOT NULL DEFAULT ({NOW})
        );
        CREATE TABLE IF NOT EXISTS boards (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL UNIQUE,
          board_json TEXT NOT NULL,
          board_version INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT ({NOW}),
          updated_at TEXT NOT NULL DEFAULT ({NOW}),
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
        """,
    )


def _add_accounts_and_shared_boards(conn: sqlite3.Connection) -> None:
    _run(
        conn,
        f"""
        ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT '';
        ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT '';
        ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;

        CREATE TABLE sessions (
          token_hash TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at REAL NOT NULL
        );

        ALTER TABLE boards RENAME TO old_boards;
        CREATE TABLE boards (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          is_archived INTEGER NOT NULL DEFAULT 0,
          board_json TEXT NOT NULL,
          board_version INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT ({NOW}),
          updated_at TEXT NOT NULL DEFAULT ({NOW})
        );
        CREATE TABLE board_members (
          board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
          PRIMARY KEY (board_id, user_id)
        );
        CREATE INDEX idx_board_members_user ON board_members(user_id);
        CREATE UNIQUE INDEX idx_one_owner ON board_members(board_id) WHERE role = 'owner';
        CREATE TABLE comments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
          card_id TEXT NOT NULL,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          body TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT ({NOW})
        );
        CREATE INDEX idx_comments_card ON comments(board_id, card_id);
        CREATE TABLE activity (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          message TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT ({NOW})
        );
        CREATE INDEX idx_activity_board ON activity(board_id)
        """,
    )

    for row in conn.execute("SELECT * FROM old_boards").fetchall():
        board = json.loads(row["board_json"])
        board["cards"] = {id_: with_card_defaults(card) for id_, card in board["cards"].items()}
        conn.execute(
            "INSERT INTO boards (id, name, board_json, board_version, created_at, updated_at) "
            "VALUES (?, 'My board', ?, ?, ?, ?)",
            (
                row["id"],
                json.dumps(board),
                row["board_version"],
                row["created_at"],
                row["updated_at"],
            ),
        )
        conn.execute(
            "INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, 'owner')",
            (row["id"], row["user_id"]),
        )
    conn.execute("DROP TABLE old_boards")

    # The first release had one hardcoded account. It becomes the first admin.
    conn.execute("INSERT OR IGNORE INTO users (username) VALUES ('user')")
    conn.execute("UPDATE users SET display_name = username")
    conn.execute(
        "UPDATE users SET password_hash = ?, is_admin = 1 WHERE username = 'user'",
        (hash_password("password"),),
    )
    user_id = conn.execute("SELECT id FROM users WHERE username = 'user'").fetchone()["id"]
    if not conn.execute("SELECT 1 FROM board_members WHERE user_id = ?", (user_id,)).fetchone():
        insert_board(conn, user_id, "My board", "", sample_board())


def insert_board(
    conn: sqlite3.Connection, owner_id: int, name: str, description: str, content: dict
) -> int:
    board_id = conn.execute(
        "INSERT INTO boards (name, description, board_json) VALUES (?, ?, ?)",
        (name, description, json.dumps(content)),
    ).lastrowid
    conn.execute(
        "INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, 'owner')",
        (board_id, owner_id),
    )
    return board_id


# Append only: a database's user_version is the number of migrations it has had.
MIGRATIONS = [_create_mvp_tables, _add_accounts_and_shared_boards]
