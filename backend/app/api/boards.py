from typing import Annotated

from fastapi import APIRouter, Path, Query

from backend.app.ai.chat import chat_about_board
from backend.app.schemas import (
    BoardChatRequest,
    BoardChatResponse,
    BoardContentUpdateRequest,
    BoardCreateRequest,
    BoardSettingsRequest,
    CommentRequest,
    MemberRequest,
    OwnerRequest,
)
from backend.app.sessions import CurrentUser
from backend.app.storage import boards

router = APIRouter(prefix="/api")

# The largest integer SQLite can hold.
RowId = Annotated[int, Path(le=2**63 - 1)]


@router.get("/boards")
def list_boards(user: CurrentUser) -> list[dict]:
    return boards.list_boards(user["id"])


@router.post("/boards", status_code=201)
def create_board(user: CurrentUser, payload: BoardCreateRequest) -> dict:
    return boards.create_board(user["id"], payload.name, payload.description)


@router.get("/boards/{board_id}")
def get_board(user: CurrentUser, board_id: RowId) -> dict:
    return boards.get_board(board_id, user["id"])


@router.put("/boards/{board_id}")
def put_board(user: CurrentUser, board_id: RowId, payload: BoardContentUpdateRequest) -> dict:
    content = payload.model_dump(mode="json", exclude={"version"})
    return boards.update_content(
        board_id, user["id"], lambda _: content, expected_version=payload.version
    )


@router.patch("/boards/{board_id}")
def update_settings(user: CurrentUser, board_id: RowId, payload: BoardSettingsRequest) -> dict:
    return boards.update_settings(board_id, user["id"], **payload.model_dump())


@router.delete("/boards/{board_id}", status_code=204)
def delete_board(user: CurrentUser, board_id: RowId) -> None:
    boards.delete_board(board_id, user["id"])


@router.post("/boards/{board_id}/copy", status_code=201)
def copy_board(user: CurrentUser, board_id: RowId) -> dict:
    return boards.copy_board(board_id, user["id"])


@router.put("/boards/{board_id}/members/{username}")
def set_member(
    user: CurrentUser, board_id: RowId, username: str, payload: MemberRequest
) -> list[dict]:
    return boards.set_member(board_id, user["id"], username.strip().lower(), payload.role)


@router.delete("/boards/{board_id}/members/{username}", status_code=204)
def remove_member(user: CurrentUser, board_id: RowId, username: str) -> None:
    boards.remove_member(board_id, user["id"], username)


@router.put("/boards/{board_id}/owner", status_code=204)
def transfer_ownership(user: CurrentUser, board_id: RowId, payload: OwnerRequest) -> None:
    boards.transfer_ownership(board_id, user["id"], payload.username)


@router.get("/boards/{board_id}/activity")
def list_activity(user: CurrentUser, board_id: RowId) -> list[dict]:
    return boards.list_activity(board_id, user["id"])


@router.get("/boards/{board_id}/cards/{card_id}/comments")
def list_comments(user: CurrentUser, board_id: RowId, card_id: str) -> list[dict]:
    return boards.list_comments(board_id, user["id"], card_id)


@router.post("/boards/{board_id}/cards/{card_id}/comments", status_code=201)
def add_comment(user: CurrentUser, board_id: RowId, card_id: str, payload: CommentRequest) -> dict:
    return boards.add_comment(board_id, user["id"], card_id, payload.body)


@router.delete("/boards/{board_id}/comments/{comment_id}", status_code=204)
def delete_comment(user: CurrentUser, board_id: RowId, comment_id: RowId) -> None:
    boards.delete_comment(board_id, user["id"], comment_id)


@router.post("/boards/{board_id}/chat")
def board_chat(user: CurrentUser, board_id: RowId, payload: BoardChatRequest) -> BoardChatResponse:
    return chat_about_board(board_id, user["id"], payload)


@router.get("/tasks")
def list_tasks(user: CurrentUser) -> list[dict]:
    return boards.list_tasks(user["id"], user["username"])


@router.get("/search")
def search(
    user: CurrentUser, q: Annotated[str, Query(min_length=2, max_length=100)]
) -> list[dict]:
    return boards.search_cards(user["id"], q)
