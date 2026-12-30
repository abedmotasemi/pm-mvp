from copy import deepcopy

from backend.app.board_content import with_card_defaults

EDITABLE_FIELDS = ["title", "details", "priority", "due_date", "labels", "assignee"]


class BoardOperationError(Exception):
    pass


def apply_operations(board: dict, operations: list[dict]) -> dict:
    next_board = deepcopy(board)

    for operation in operations:
        operation_type = operation.get("type")

        if operation_type == "create":
            _apply_create(next_board, operation)
        elif operation_type == "move":
            _apply_move(next_board, operation)
        elif operation_type == "edit":
            _apply_edit(next_board, operation)
        elif operation_type == "delete":
            _apply_delete(next_board, operation)
        else:
            raise BoardOperationError(f"Unsupported operation type: {operation_type}")

    return next_board


def _set_fields(card: dict, source: dict) -> None:
    """Copy the fields that source sets. An empty due date or assignee clears it."""
    for field in EDITABLE_FIELDS:
        value = source.get(field)
        if value is not None:
            card[field] = None if value == "" and field in ("due_date", "assignee") else value


def _get_column(board: dict, column_id: str) -> dict:
    for column in board["columns"]:
        if column["id"] == column_id:
            return column
    raise BoardOperationError(f"Column not found: {column_id}")


def _find_card_column(board: dict, card_id: str) -> dict:
    for column in board["columns"]:
        if card_id in column["cardIds"]:
            return column
    raise BoardOperationError(f"Card not found in any column: {card_id}")


def _apply_create(board: dict, operation: dict) -> None:
    column_id = operation.get("column_id")
    card = operation.get("card")

    if not isinstance(column_id, str) or not isinstance(card, dict):
        raise BoardOperationError("Create operation requires column_id and card")

    card_id = card.get("id")
    title = card.get("title")
    details = card.get("details")

    if not isinstance(card_id, str) or not card_id.strip():
        raise BoardOperationError("Create operation requires card.id")
    if card_id in board["cards"]:
        raise BoardOperationError(f"Card already exists: {card_id}")
    if not isinstance(title, str) or not title.strip():
        raise BoardOperationError("Create operation requires card.title")
    if not isinstance(details, str):
        raise BoardOperationError("Create operation requires card.details")

    target_column = _get_column(board, column_id)
    new_card = with_card_defaults({"id": card_id})
    _set_fields(new_card, card)
    board["cards"][card_id] = new_card

    target_index = operation.get("target_index")
    if isinstance(target_index, int) and 0 <= target_index <= len(target_column["cardIds"]):
        target_column["cardIds"].insert(target_index, card_id)
    else:
        target_column["cardIds"].append(card_id)


def _apply_move(board: dict, operation: dict) -> None:
    card_id = operation.get("card_id")
    target_column_id = operation.get("target_column_id")

    if not isinstance(card_id, str) or not isinstance(target_column_id, str):
        raise BoardOperationError("Move operation requires card_id and target_column_id")

    if card_id not in board["cards"]:
        raise BoardOperationError(f"Card not found: {card_id}")

    source_column = _find_card_column(board, card_id)
    target_column = _get_column(board, target_column_id)

    source_column["cardIds"] = [cid for cid in source_column["cardIds"] if cid != card_id]

    target_index = operation.get("target_index")
    if isinstance(target_index, int) and 0 <= target_index <= len(target_column["cardIds"]):
        target_column["cardIds"].insert(target_index, card_id)
    else:
        target_column["cardIds"].append(card_id)


def _apply_edit(board: dict, operation: dict) -> None:
    card_id = operation.get("card_id")
    if not isinstance(card_id, str) or card_id not in board["cards"]:
        raise BoardOperationError(f"Card not found: {card_id}")

    if all(operation.get(field) is None for field in EDITABLE_FIELDS):
        raise BoardOperationError("Edit operation requires a field to change")

    title = operation.get("title")
    if title is not None and (not isinstance(title, str) or not title.strip()):
        raise BoardOperationError("Edit operation title must be a non-empty string")

    _set_fields(board["cards"][card_id], operation)


def _apply_delete(board: dict, operation: dict) -> None:
    card_id = operation.get("card_id")
    if not isinstance(card_id, str) or card_id not in board["cards"]:
        raise BoardOperationError(f"Card not found: {card_id}")

    del board["cards"][card_id]
    for column in board["columns"]:
        column["cardIds"] = [cid for cid in column["cardIds"] if cid != card_id]
