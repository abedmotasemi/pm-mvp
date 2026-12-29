import pytest

from backend.app.board_ops import BoardOperationError, apply_operations
from backend.app.storage import DEFAULT_BOARD


def _base_board() -> dict:
    import copy

    return copy.deepcopy(DEFAULT_BOARD)


def test_apply_create_operation() -> None:
    board = _base_board()
    result = apply_operations(
        board,
        [
            {
                "type": "create",
                "column_id": "col-backlog",
                "card": {
                    "id": "card-new",
                    "title": "New task",
                    "details": "Details",
                },
            }
        ],
    )

    assert "card-new" in result["cards"]
    assert "card-new" in result["columns"][0]["cardIds"]


def test_apply_move_operation() -> None:
    board = _base_board()
    result = apply_operations(
        board,
        [
            {
                "type": "move",
                "card_id": "card-1",
                "target_column_id": "col-review",
                "target_index": 0,
            }
        ],
    )

    review_column = next(column for column in result["columns"] if column["id"] == "col-review")
    assert review_column["cardIds"][0] == "card-1"


def test_apply_edit_operation() -> None:
    board = _base_board()
    result = apply_operations(
        board,
        [{"type": "edit", "card_id": "card-1", "title": "Renamed"}],
    )

    assert result["cards"]["card-1"]["title"] == "Renamed"


def test_apply_delete_operation() -> None:
    board = _base_board()
    result = apply_operations(
        board,
        [{"type": "delete", "card_id": "card-1"}],
    )

    assert "card-1" not in result["cards"]
    for column in result["columns"]:
        assert "card-1" not in column["cardIds"]


def test_apply_operations_raises_for_invalid_card() -> None:
    board = _base_board()

    with pytest.raises(BoardOperationError):
        apply_operations(
            board,
            [{"type": "move", "card_id": "missing", "target_column_id": "col-review"}],
        )
