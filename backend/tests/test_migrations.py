"""Upgrading a database written by the first release must keep the user's board."""

import json
import sqlite3
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.storage import db
from backend.tests.conftest import dump

# Copied from the first release, so that later changes to the app cannot alter it.
FIRST_RELEASE_SQL = """
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE boards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  board_json TEXT NOT NULL,
  board_version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_boards_user_id ON boards(user_id);
"""
OLD_BOARD = {
    "columns": [
        {"id": "col-backlog", "title": "Ideas", "cardIds": ["card-x"]},
        {"id": "col-discovery", "title": "Discovery", "cardIds": []},
        {"id": "col-progress", "title": "In Progress", "cardIds": []},
        {"id": "col-review", "title": "Review", "cardIds": []},
        {"id": "col-done", "title": "Done", "cardIds": []},
    ],
    "cards": {"card-x": {"id": "card-x", "title": "Mine", "details": "Keep me"}},
}


@pytest.fixture
def old_db(tmp_path: Path) -> Path:
    path = tmp_path / "old.sqlite3"
    conn = sqlite3.connect(path)
    conn.executescript(FIRST_RELEASE_SQL)
    conn.execute("INSERT INTO users (username) VALUES ('user')")
    conn.execute(
        "INSERT INTO boards (user_id, board_json, board_version) VALUES (1, ?, 5)",
        (json.dumps(OLD_BOARD),),
    )
    conn.commit()
    conn.close()
    db.set_db_path(path)
    return path


def test_first_release_board_is_kept_and_editable(old_db: Path) -> None:
    with TestClient(app) as client:
        client.post("/api/login", json={"username": "user", "password": "password"})
        boards = client.get("/api/boards").json()
        assert [(board["name"], board["role"]) for board in boards] == [("My board", "owner")]

        url = f"/api/boards/{boards[0]['id']}"
        board = client.get(url).json()
        assert board["version"] == 5
        assert board["columns"] == OLD_BOARD["columns"]
        assert board["cards"]["card-x"]["details"] == "Keep me"
        assert board["cards"]["card-x"]["priority"] == "none"
        assert client.put(url, json=board).status_code == 200


def test_migrations_run_once(old_db: Path) -> None:
    db.init_db()
    before = dump(old_db)
    db.init_db()
    assert dump(old_db) == before


def test_failed_migration_changes_nothing(
    old_db: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    before = dump(old_db)

    def broken(_: sqlite3.Connection) -> None:
        raise RuntimeError("broken")

    monkeypatch.setattr(db, "MIGRATIONS", [*db.MIGRATIONS, broken])
    with pytest.raises(RuntimeError):
        db.init_db()
    assert dump(old_db) == before
