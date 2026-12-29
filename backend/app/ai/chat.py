"""Turns a chat message into a reply and, if the model asks for it, board changes."""

from pydantic import ValidationError

from backend.app.ai.client import AIRequestError, openai_client
from backend.app.ai.operations import BoardOperationError, apply_operations
from backend.app.schemas import AIReply, BoardChatRequest, BoardChatResponse, BoardPayload
from backend.app.storage import get_or_create_board, update_board

UNUSABLE_REPLY = AIReply(
    assistant_message=(
        "I could not safely translate that request into a valid board change. "
        "Please try naming the card and the column, for example: "
        "move \"Card title\" to Done."
    ),
    operations=[],
)


def chat_about_board(username: str, request: BoardChatRequest) -> BoardChatResponse:
    ai_result = openai_client.board_chat_response(
        board=get_or_create_board(username),
        question=request.question,
        history=[message.model_dump() for message in request.history],
    )
    try:
        reply = AIReply.model_validate(ai_result)
    except ValidationError as exc:
        raise AIRequestError("Invalid structured AI response") from exc

    board = None
    if reply.operations:
        operations = [op.model_dump(exclude_none=True) for op in reply.operations]
        try:
            # The board may have changed while the model was replying, so the
            # operations are applied to the current board, not the one it saw.
            board = update_board(username, lambda current: _apply(current, operations))
        except (BoardOperationError, ValidationError):
            reply = UNUSABLE_REPLY

    return BoardChatResponse(
        assistant_message=reply.assistant_message,
        operations=reply.operations,
        board=board or get_or_create_board(username),
    )


def _apply(board: dict, operations: list[dict]) -> dict:
    return BoardPayload.model_validate(apply_operations(board, operations)).model_dump()
