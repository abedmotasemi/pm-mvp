"""Boards, their members, comments and activity.

Every function takes the id of the user who is asking and checks their role on
the board. A board they are not a member of is reported as not found.
"""

import json
import sqlite3
from collections.abc import Callable

from backend.app.board_content import DONE_COLUMN_ID, blank_board
from backend.app.board_diff import describe_changes
from backend.app.errors import ConflictError, ForbiddenError, InvalidError, NotFoundError
from backend.app.storage.db import NOW, insert_board, read, transaction

ROLES = ["viewer", "editor", "owner"]
ACTIVITY_LIMIT = 50
SEARCH_LIMIT = 100
MAX_NAME = 100


def _require(conn: sqlite3.Connection, board_id: int, user_id: int, role: str) -> sqlite3.Row:
    row = conn.execute(
        "SELECT boards.*, role FROM boards JOIN board_members ON board_id = boards.id "
        "WHERE boards.id = ? AND user_id = ?",
        (board_id, user_id),
    ).fetchone()
    if row is None:
        raise NotFoundError("Board not found")
    if ROLES.index(row["role"]) < ROLES.index(role):
        raise ForbiddenError(f"Only a board {role} can do this")
    return row


def _require_writable(conn: sqlite3.Connection, board_id: int, user_id: int) -> sqlite3.Row:
    row = _require(conn, board_id, user_id, "editor")
    if row["is_archived"]:
        raise ForbiddenError("This board is archived. Restore it to make changes.")
    return row


def _members(conn: sqlite3.Connection, board_id: int) -> list[dict]:
    rows = conn.execute(
        "SELECT username, display_name, role FROM board_members "
        "JOIN users ON users.id = user_id WHERE board_id = ? "
        "ORDER BY role != 'owner', username",
        (board_id,),
    )
    return [dict(row) for row in rows]


def _log(conn: sqlite3.Connection, board_id: int, user_id: int, message: str) -> None:
    conn.execute(
        "INSERT INTO activity (board_id, user_id, message) VALUES (?, ?, ?)",
        (board_id, user_id, message),
    )


def _detail(conn: sqlite3.Connection, board_id: int, user_id: int) -> dict:
    row = _require(conn, board_id, user_id, "viewer")
    return {
        "id": row["id"],
        "name": row["name"],
        "description": row["description"],
        "is_archived": bool(row["is_archived"]),
        "role": row["role"],
        "members": _members(conn, board_id),
        "version": row["board_version"],
        **json.loads(row["board_json"]),
    }


def list_boards(user_id: int) -> list[dict]:
    with read() as conn:
        rows = conn.execute(
            "SELECT boards.*, mine.role, users.username AS owner, "
            "(SELECT COUNT(*) FROM board_members WHERE board_id = boards.id) AS member_count "
            "FROM boards "
            "JOIN board_members mine ON mine.board_id = boards.id AND mine.user_id = ? "
            "JOIN board_members own ON own.board_id = boards.id AND own.role = 'owner' "
            "JOIN users ON users.id = own.user_id "
            "ORDER BY boards.updated_at DESC, boards.id DESC",
            (user_id,),
        ).fetchall()

    boards = []
    for row in rows:
        content = json.loads(row["board_json"])
        done = next(c for c in content["columns"] if c["id"] == DONE_COLUMN_ID)
        boards.append(
            {
                "id": row["id"],
                "name": row["name"],
                "description": row["description"],
                "is_archived": bool(row["is_archived"]),
                "role": row["role"],
                "owner": row["owner"],
                "member_count": row["member_count"],
                "card_count": len(content["cards"]),
                "done_count": len(done["cardIds"]),
                "updated_at": row["updated_at"],
            }
        )
    return boards


def create_board(user_id: int, name: str, description: str) -> dict:
    with transaction() as conn:
        board_id = insert_board(conn, user_id, name, description, blank_board())
        _log(conn, board_id, user_id, "created the board")
        return _detail(conn, board_id, user_id)


def copy_board(board_id: int, user_id: int) -> dict:
    """A private copy of the columns and cards, without members, comments or activity."""
    with transaction() as conn:
        row = _require(conn, board_id, user_id, "viewer")
        content = json.loads(row["board_json"])
        for card in content["cards"].values():
            card["assignee"] = None
        name = f"Copy of {row['name']}"[:MAX_NAME]
        copy_id = insert_board(conn, user_id, name, row["description"], content)
        _log(conn, copy_id, user_id, f'copied the board from "{row["name"]}"')
        return _detail(conn, copy_id, user_id)


def get_board(board_id: int, user_id: int) -> dict:
    with read() as conn:
        return _detail(conn, board_id, user_id)


def update_settings(
    board_id: int,
    user_id: int,
    *,
    name: str | None = None,
    description: str | None = None,
    is_archived: bool | None = None,
) -> dict:
    changes = {"name": name, "description": description, "is_archived": is_archived}
    with transaction() as conn:
        row = _require(conn, board_id, user_id, "owner")
        for column, value in changes.items():
            if value is None or value == row[column]:
                continue
            conn.execute(
                f"UPDATE boards SET {column} = ?, updated_at = {NOW} WHERE id = ?",
                (value, board_id),
            )
            if column == "is_archived":
                message = "archived the board" if value else "restored the board"
            elif column == "name":
                message = f'renamed the board to "{value}"'
            else:
                message = "changed the board description"
            _log(conn, board_id, user_id, message)
        return _detail(conn, board_id, user_id)


def delete_board(board_id: int, user_id: int) -> None:
    with transaction() as conn:
        _require(conn, board_id, user_id, "owner")
        conn.execute("DELETE FROM boards WHERE id = ?", (board_id,))


def update_content(
    board_id: int,
    user_id: int,
    change: Callable[[dict], dict],
    expected_version: int | None = None,
) -> dict:
    """Apply change to the current columns and cards atomically, and return the board.

    Raises ConflictError if expected_version is given and is not current.
    """
    with transaction() as conn:
        row = _require_writable(conn, board_id, user_id)
        if expected_version is not None and expected_version != row["board_version"]:
            raise ConflictError("The board was changed elsewhere")

        before = json.loads(row["board_json"])
        after = change(before)
        usernames = {member["username"] for member in _members(conn, board_id)}
        for card in after["cards"].values():
            if card["assignee"] and card["assignee"] not in usernames:
                raise InvalidError(f"{card['assignee']} is not a member of this board")

        _save_content(conn, board_id, after)
        for message in describe_changes(before, after):
            _log(conn, board_id, user_id, message)
        conn.executemany(
            "DELETE FROM comments WHERE board_id = ? AND card_id = ?",
            [(board_id, card_id) for card_id in before["cards"].keys() - after["cards"].keys()],
        )
        return _detail(conn, board_id, user_id)


def _save_content(conn: sqlite3.Connection, board_id: int, content: dict) -> None:
    conn.execute(
        "UPDATE boards SET board_json = ?, board_version = board_version + 1, "
        f"updated_at = {NOW} WHERE id = ?",
        (json.dumps(content), board_id),
    )


def set_member(board_id: int, user_id: int, username: str, role: str) -> list[dict]:
    """Add a member, or change the role of an existing one."""
    with transaction() as conn:
        _require(conn, board_id, user_id, "owner")
        member = conn.execute(
            "SELECT id FROM users WHERE username = ? AND is_active", (username,)
        ).fetchone()
        if member is None:
            raise NotFoundError(f"There is no user called {username}")
        if member["id"] == user_id:
            raise InvalidError("The owner's role cannot be changed")
        conn.execute(
            "INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, ?) "
            "ON CONFLICT (board_id, user_id) DO UPDATE SET role = excluded.role",
            (board_id, member["id"], role),
        )
        _log(conn, board_id, user_id, f"made {username} a board {role}")
        return _members(conn, board_id)


def remove_member(board_id: int, user_id: int, username: str) -> None:
    """Remove a member and unassign their cards. Members can also remove themselves."""
    with transaction() as conn:
        row = _require(conn, board_id, user_id, "viewer")
        member = conn.execute(
            "SELECT user_id, role FROM board_members JOIN users ON users.id = user_id "
            "WHERE board_id = ? AND username = ?",
            (board_id, username),
        ).fetchone()
        if member is None or member["user_id"] != user_id:
            _require(conn, board_id, user_id, "owner")
        if member is None:
            raise NotFoundError(f"{username} is not a member of this board")
        if member["role"] == "owner":
            raise InvalidError("The owner cannot leave the board")

        conn.execute(
            "DELETE FROM board_members WHERE board_id = ? AND user_id = ?",
            (board_id, member["user_id"]),
        )
        content = json.loads(row["board_json"])
        assigned = [card for card in content["cards"].values() if card["assignee"] == username]
        if assigned:
            for card in assigned:
                card["assignee"] = None
            _save_content(conn, board_id, content)
        left = member["user_id"] == user_id
        _log(conn, board_id, user_id, "left the board" if left else f"removed {username}")


def transfer_ownership(board_id: int, user_id: int, username: str) -> None:
    """Make another member the owner. The previous owner stays as an editor."""
    with transaction() as conn:
        _require(conn, board_id, user_id, "owner")
        member = conn.execute(
            "SELECT user_id FROM board_members JOIN users ON users.id = user_id "
            "WHERE board_id = ? AND username = ? AND is_active AND role != 'owner'",
            (board_id, username),
        ).fetchone()
        if member is None:
            raise InvalidError("The new owner must be another active member of the board")
        # In this order, because a board can only have one owner at a time.
        for new_role, member_id in [("editor", user_id), ("owner", member["user_id"])]:
            conn.execute(
                "UPDATE board_members SET role = ? WHERE board_id = ? AND user_id = ?",
                (new_role, board_id, member_id),
            )
        _log(conn, board_id, user_id, f"made {username} the board owner")


def _find_cards(user_id: int, matches: Callable[[dict], bool]) -> list[dict]:
    """The matching cards on all the active boards of the user."""
    with read() as conn:
        rows = conn.execute(
            "SELECT boards.id, name, board_json FROM boards "
            "JOIN board_members ON board_id = boards.id "
            "WHERE user_id = ? AND NOT is_archived ORDER BY name, boards.id",
            (user_id,),
        ).fetchall()

    found = []
    for row in rows:
        content = json.loads(row["board_json"])
        for column in content["columns"]:
            for card_id in column["cardIds"]:
                card = content["cards"][card_id]
                if matches(card):
                    found.append(
                        {
                            "board_id": row["id"],
                            "board_name": row["name"],
                            "column_title": column["title"],
                            "is_done": column["id"] == DONE_COLUMN_ID,
                            "card": card,
                        }
                    )
    return found


def list_tasks(user_id: int, username: str) -> list[dict]:
    return _find_cards(user_id, lambda card: card["assignee"] == username)


def search_cards(user_id: int, text: str) -> list[dict]:
    """Cards with the text in their title, details or labels."""
    text = text.strip().lower()

    def matches(card: dict) -> bool:
        return text in "\n".join([card["title"], card["details"], *card["labels"]]).lower()

    return _find_cards(user_id, matches)[:SEARCH_LIMIT]


def list_activity(board_id: int, user_id: int) -> list[dict]:
    with read() as conn:
        _require(conn, board_id, user_id, "viewer")
        rows = conn.execute(
            "SELECT activity.id, display_name AS author, message, activity.created_at "
            "FROM activity JOIN users ON users.id = user_id "
            "WHERE board_id = ? ORDER BY activity.id DESC LIMIT ?",
            (board_id, ACTIVITY_LIMIT),
        )
        return [dict(row) for row in rows]


_COMMENTS_SQL = (
    "SELECT comments.id, username, display_name AS author, body, comments.created_at "
    "FROM comments JOIN users ON users.id = user_id "
)


def list_comments(board_id: int, user_id: int, card_id: str) -> list[dict]:
    with read() as conn:
        _require(conn, board_id, user_id, "viewer")
        rows = conn.execute(
            _COMMENTS_SQL + "WHERE board_id = ? AND card_id = ? ORDER BY comments.id",
            (board_id, card_id),
        )
        return [dict(row) for row in rows]


def add_comment(board_id: int, user_id: int, card_id: str, body: str) -> dict:
    with transaction() as conn:
        row = _require_writable(conn, board_id, user_id)
        card = json.loads(row["board_json"])["cards"].get(card_id)
        if card is None:
            raise NotFoundError("Card not found")
        comment_id = conn.execute(
            "INSERT INTO comments (board_id, card_id, user_id, body) VALUES (?, ?, ?, ?)",
            (board_id, card_id, user_id, body),
        ).lastrowid
        _log(conn, board_id, user_id, f'commented on "{card["title"]}"')
        return dict(
            conn.execute(_COMMENTS_SQL + "WHERE comments.id = ?", (comment_id,)).fetchone()
        )


def delete_comment(board_id: int, user_id: int, comment_id: int) -> None:
    """Authors can delete their own comments, and the board owner can delete any."""
    with transaction() as conn:
        row = _require_writable(conn, board_id, user_id)
        comment = conn.execute(
            "SELECT user_id FROM comments WHERE id = ? AND board_id = ?", (comment_id, board_id)
        ).fetchone()
        if comment is None:
            raise NotFoundError("Comment not found")
        if comment["user_id"] != user_id and row["role"] != "owner":
            raise ForbiddenError("You can only delete your own comments")
        conn.execute("DELETE FROM comments WHERE id = ?", (comment_id,))
