from fastapi import APIRouter

from backend.app import login_limit
from backend.app.errors import InvalidError
from backend.app.schemas import UserCreateRequest, UserUpdateRequest
from backend.app.sessions import AdminUser
from backend.app.storage import users

router = APIRouter(prefix="/api/users")


@router.get("")
def list_users(_: AdminUser) -> list[dict]:
    return users.list_users()


@router.post("", status_code=201)
def create_user(_: AdminUser, payload: UserCreateRequest) -> dict:
    return users.create_user(**payload.model_dump())


@router.patch("/{username}")
def update_user(admin: AdminUser, username: str, payload: UserUpdateRequest) -> dict:
    # Admins cannot lock themselves out, so there is always at least one.
    if username == admin["username"] and (payload.is_admin is False or payload.is_active is False):
        raise InvalidError("You cannot remove your own administrator access")
    user = users.update_user(username, **payload.model_dump())
    if payload.password:
        login_limit.clear(username)
    return user
