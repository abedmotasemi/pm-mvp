# Database Model

SQLite, at `/app/data/pm.sqlite3` in the container. The schema is defined by the migrations in `backend/app/storage/db.py`; `PRAGMA user_version` is the number of migrations a database has had.

| Table | Holds |
| --- | --- |
| `users` | Username (lower case, unique), display name, password hash, `is_admin`, `is_active` |
| `sessions` | SHA-256 of the session cookie, user, expiry |
| `boards` | Name, description, `is_archived`, `board_json`, `board_version` |
| `board_members` | One row per member of a board, with the role `owner`, `editor` or `viewer`; exactly one owner |
| `comments` | Comments on a card. `card_id` refers to a card inside `board_json` |
| `activity` | What each user did on a board, as readable text |

Users are deactivated, not deleted, so their boards and comments stay. Deleting a board deletes its members, comments and activity.

## board_json

```json
{
  "columns": [{ "id": "col-backlog", "title": "Backlog", "cardIds": ["card-1"] }],
  "cards": {
    "card-1": {
      "id": "card-1",
      "title": "Example",
      "details": "",
      "priority": "none",
      "due_date": "2027-01-31",
      "labels": ["design"],
      "assignee": "user",
      "checklist": [{ "id": "step-1", "text": "First step", "done": false }]
    }
  }
}
```

Rules, enforced by `backend/app/schemas.py` and `storage/boards.py`:

- The five fixed columns, in order; every card is in exactly one of them.
- `priority` is `none`, `low`, `medium` or `high`. `due_date` and `assignee` can be null.
- An assignee must be a member of the board. Removing a member unassigns their cards.
- Removing a card deletes its comments.

`board_version` increases with every change to `board_json`. A save must send the version it was based on, and gets a 409 if the board has changed since.
