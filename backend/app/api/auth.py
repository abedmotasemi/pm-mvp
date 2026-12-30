import os

from fastapi import APIRouter, HTTPException, Request, Response

from backend.app import login_limit
from backend.app.schemas import (
    AccountUpdateRequest,
    LoginRequest,
    PasswordChangeRequest,
    RegisterRequest,
)
from backend.app.sessions import CurrentUser, end_session, get_session_user, start_session
from backend.app.storage import users

router = APIRouter(prefix="/api")


def _can_register() -> bool:
    return os.getenv("PM_ALLOW_REGISTRATION", "true").lower() != "false"


def _session(user: dict | None) -> dict:
    return {
        "authenticated": user is not None,
        "user": user,
        "can_register": _can_register(),
    }


@router.get("/session")
def get_session(request: Request) -> dict:
    return _session(get_session_user(request))


@router.post("/register", status_code=201)
def register(payload: RegisterRequest, response: Response) -> dict:
    if not _can_register():
        raise HTTPException(status_code=403, detail="Ask an administrator for an account")
    user = users.create_user(**payload.model_dump())
    start_session(response, user)
    return _session(user)


@router.post("/login")
def login(payload: LoginRequest, response: Response) -> dict:
    if login_limit.is_blocked(payload.username):
        raise HTTPException(
            status_code=429, detail="Too many failed attempts. Try again in 15 minutes."
        )
    user = users.authenticate(payload.username, payload.password)
    if user is None:
        login_limit.record_failure(payload.username)
        raise HTTPException(status_code=401, detail="Invalid username or password")
    login_limit.clear(payload.username)
    start_session(response, user)
    return _session(user)


@router.post("/logout")
def logout(request: Request, response: Response) -> dict:
    end_session(request, response)
    return _session(None)


@router.patch("/account")
def update_account(user: CurrentUser, payload: AccountUpdateRequest) -> dict:
    return users.update_user(user["username"], display_name=payload.display_name)


@router.post("/account/password", status_code=204)
def change_password(user: CurrentUser, payload: PasswordChangeRequest, response: Response) -> None:
    """Signs the user out everywhere else, and keeps them signed in here."""
    users.change_password(user["username"], payload.current_password, payload.new_password)
    start_session(response, user)
