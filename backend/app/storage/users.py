"""Accounts and their login sessions."""

import hashlib
import secrets
import sqlite3
import time

from backend.app.board_content import sample_board
from backend.app.errors import ConflictError, InvalidError, NotFoundError
from backend.app.security import hash_password, verify_password
from backend.app.storage.db import NOW, insert_board, read, transaction

SESSION_SECONDS = 60 * 60 * 8


def _user(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "username": row["username"],
        "display_name": row["display_name"],
        "is_admin": bool(row["is_admin"]),
        "is_active": bool(row["is_active"]),
        "created_at": row["created_at"],
    }


def create_user(username: str, password: str, display_name: str, is_admin: bool = False) -> dict:
    """Create an account with a sample board, so its first screen is not empty."""
    password_hash = hash_password(password)
    with transaction() as conn:
        try:
            user_id = conn.execute(
                "INSERT INTO users (username, password_hash, display_name, is_admin) "
                "VALUES (?, ?, ?, ?)",
                (username, password_hash, display_name or username, is_admin),
            ).lastrowid
        except sqlite3.IntegrityError as exc:
            raise ConflictError("That username is already taken") from exc
        insert_board(conn, user_id, "My board", "", sample_board())
        return _user(conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone())


def list_users() -> list[dict]:
    with read() as conn:
        return [_user(row) for row in conn.execute("SELECT * FROM users ORDER BY username")]


def authenticate(username: str, password: str) -> dict | None:
    with read() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE username = ? AND is_active", (username,)
        ).fetchone()
    if row is None or not verify_password(password, row["password_hash"]):
        return None
    return _user(row)


def update_user(
    username: str,
    *,
    display_name: str | None = None,
    is_admin: bool | None = None,
    is_active: bool | None = None,
    password: str | None = None,
) -> dict:
    """Change the given fields. A new password or deactivation ends all sessions."""
    changes = {
        "display_name": display_name,
        "is_admin": is_admin,
        "is_active": is_active,
        "password_hash": hash_password(password) if password else None,
    }
    changes = {column: value for column, value in changes.items() if value is not None}
    with transaction() as conn:
        row = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
        if row is None:
            raise NotFoundError("User not found")
        for column, value in changes.items():
            conn.execute(
                f"UPDATE users SET {column} = ?, updated_at = {NOW} WHERE id = ?",
                (value, row["id"]),
            )
        if password or is_active is False:
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (row["id"],))
        return _user(conn.execute("SELECT * FROM users WHERE id = ?", (row["id"],)).fetchone())


def change_password(username: str, current: str, new: str) -> None:
    if authenticate(username, current) is None:
        raise InvalidError("Your current password is not correct")
    update_user(username, password=new)


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    now = time.time()
    with transaction() as conn:
        conn.execute("DELETE FROM sessions WHERE expires_at <= ?", (now,))
        conn.execute(
            "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
            (_hash_token(token), user_id, now + SESSION_SECONDS),
        )
    return token


def end_session(token: str) -> None:
    with transaction() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_hash_token(token),))


def get_session_user(token: str) -> dict | None:
    with read() as conn:
        row = conn.execute(
            "SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id "
            "WHERE token_hash = ? AND expires_at > ? AND is_active",
            (_hash_token(token), time.time()),
        ).fetchone()
    return _user(row) if row else None
