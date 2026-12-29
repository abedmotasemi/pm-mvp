from fastapi import APIRouter, HTTPException, Request, Response

from backend.app.schemas import LoginRequest
from backend.app.sessions import (
    SESSION_COOKIE,
    SESSION_SECONDS,
    create_session,
    end_session,
    get_session_user,
)

AUTH_USERNAME = "user"
AUTH_PASSWORD = "password"

router = APIRouter(prefix="/api")


@router.get("/session")
def get_session(request: Request) -> dict[str, str | bool]:
    username = get_session_user(request)
    if not username:
        return {"authenticated": False}
    return {"authenticated": True, "username": username}


@router.post("/login")
def login(payload: LoginRequest, response: Response) -> dict[str, str | bool]:
    if payload.username != AUTH_USERNAME or payload.password != AUTH_PASSWORD:
        raise HTTPException(status_code=401, detail="Invalid username or password")

    response.set_cookie(
        key=SESSION_COOKIE,
        value=create_session(payload.username),
        httponly=True,
        samesite="lax",
        secure=False,
        max_age=SESSION_SECONDS,
        path="/",
    )
    return {"authenticated": True, "username": payload.username}


@router.post("/logout")
def logout(request: Request, response: Response) -> dict[str, bool]:
    end_session(request)
    response.delete_cookie(key=SESSION_COOKIE, path="/")
    return {"authenticated": False}
