# Database Model Proposal (Part 5)

## Scope

This proposal defines the SQLite data model for one board JSON blob per user.
It is intentionally minimal for MVP and aligned with current frontend board shape.

## Goals

- Keep persistence simple and reliable for local Docker execution.
- Support one board per user in MVP, while allowing multi-user support later.
- Store board as a single JSON document per user.
- Preserve enough metadata for debugging and future migrations.

## Non-goals (Part 5)

- No API implementation here (Part 6).
- No frontend integration here (Part 7).
- No normalization of cards/columns into relational tables.

## SQLite file and connection

- Database engine: SQLite.
- File path in container: /app/data/pm.sqlite3.
- Host persistence: mount Docker volume to /app/data in later step.
- Enable foreign keys on connection startup: PRAGMA foreign_keys = ON.

## Schema (SQL)

```sql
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
```

## Why this schema

- users.username is unique, so user lookup is deterministic.
- boards.user_id is unique, enforcing exactly one board per user.
- board_json stores full board document for simple read/write.
- board_version supports future schema upgrades.
- created_at and updated_at help trace history and debugging.

## Board JSON contract (stored in boards.board_json)

Stored JSON should match frontend structure from src/lib/kanban.ts:

```json
{
  "columns": [
    {
      "id": "col-backlog",
      "title": "Backlog",
      "cardIds": ["card-1", "card-2"]
    }
  ],
  "cards": {
    "card-1": {
      "id": "card-1",
      "title": "Example",
      "details": "Example details"
    }
  }
}
```

## Initialization and migration strategy

On backend startup (Part 6 implementation):

1. Ensure parent data directory exists.
2. Open SQLite connection.
3. Execute CREATE TABLE IF NOT EXISTS statements.
4. Optionally ensure a user row exists for username user after first login.
5. For first board read, lazily create a default board row if missing.

Migration policy:

- Keep a simple migration table if needed later.
- For MVP, IF NOT EXISTS schema creation is sufficient.
- If board_json shape changes, bump board_version and transform on read/write.

## Repository-level operations (planned for Part 6)

- get_or_create_user(username) -> user_id
- get_board_by_user(username) -> board JSON
- upsert_board_by_user(username, board JSON) -> saved board JSON
- seed_default_board_for_user(username) when board does not exist

## Validation rules for board_json (Part 6)

- columns must be an array.
- cards must be an object map.
- each column requires id, title, cardIds.
- each card requires id, title, details.
- every id in cardIds must exist in cards map.

## Test plan for Part 5 and Part 6 handoff

- DB init test: DB file and tables are created on first run.
- User uniqueness test: duplicate username rejected.
- One-board-per-user test: second board insert for same user rejected by unique constraint.
- CRUD test: board read/write roundtrip preserves JSON content.
- Missing board test: default board is created lazily and then returned.

## Open decisions to confirm before Part 6

1. Is /app/data/pm.sqlite3 as the in-container DB path approved?
2. Should default board be created on first successful login, or lazily on first board read?
3. Is board_version default 1 approved for future migration compatibility?
