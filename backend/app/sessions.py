"""In-memory login sessions. A backend restart signs everyone out."""

import secrets
import time
from typing import Annotated

from fastapi import Depends, HTTPException, Request

SESSION_COOKIE = "pm_session"
SESSION_SECONDS = 60 * 60 * 8
# Session id -> (username, expiry time)
SESSIONS: dict[str, tuple[str, float]] = {}


def create_session(username: str) -> str:
    now = time.time()
    for session_id in [key for key, (_, expires_at) in SESSIONS.items() if expires_at <= now]:
        SESSIONS.pop(session_id, None)

    session_id = secrets.token_urlsafe(32)
    SESSIONS[session_id] = (username, now + SESSION_SECONDS)
    return session_id


def end_session(request: Request) -> None:
    SESSIONS.pop(request.cookies.get(SESSION_COOKIE, ""), None)


def get_session_user(request: Request) -> str | None:
    session_id = request.cookies.get(SESSION_COOKIE, "")
    username, expires_at = SESSIONS.get(session_id, (None, 0))
    if expires_at <= time.time():
        SESSIONS.pop(session_id, None)
        return None
    return username


def require_user(request: Request) -> str:
    username = get_session_user(request)
    if not username:
        raise HTTPException(status_code=401, detail="Authentication required")
    return username


CurrentUser = Annotated[str, Depends(require_user)]
