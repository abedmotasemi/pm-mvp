from fastapi import APIRouter, HTTPException

from backend.app.schemas import BoardUpdateRequest
from backend.app.sessions import CurrentUser
from backend.app.storage import BoardConflictError, get_or_create_board, update_board

router = APIRouter(prefix="/api/board")


@router.get("")
def get_board(username: CurrentUser) -> dict:
    return get_or_create_board(username)


@router.put("")
def put_board(username: CurrentUser, payload: BoardUpdateRequest) -> dict:
    board = payload.model_dump(exclude={"version"})
    try:
        return update_board(username, lambda _: board, expected_version=payload.version)
    except BoardConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
