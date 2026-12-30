"""The session cookie, and the dependencies that require sign-in."""

from typing import Annotated

from fastapi import Depends, HTTPException, Request, Response

from backend.app.storage import users

SESSION_COOKIE = "pm_session"


def start_session(response: Response, user: dict) -> None:
    response.set_cookie(
        key=SESSION_COOKIE,
        value=users.create_session(user["id"]),
        httponly=True,
        samesite="lax",
        secure=False,
        max_age=users.SESSION_SECONDS,
        path="/",
    )


def end_session(request: Request, response: Response) -> None:
    users.end_session(request.cookies.get(SESSION_COOKIE, ""))
    response.delete_cookie(key=SESSION_COOKIE, path="/")


def get_session_user(request: Request) -> dict | None:
    return users.get_session_user(request.cookies.get(SESSION_COOKIE, ""))


def require_user(request: Request) -> dict:
    user = get_session_user(request)
    if user is None:
        raise HTTPException(status_code=401, detail="Authentication required")
    return user


CurrentUser = Annotated[dict, Depends(require_user)]


def require_admin(user: CurrentUser) -> dict:
    if not user["is_admin"]:
        raise HTTPException(status_code=403, detail="Only an administrator can do this")
    return user


AdminUser = Annotated[dict, Depends(require_admin)]
