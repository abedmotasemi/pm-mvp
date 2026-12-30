import pytest

from backend.app.ai.operations import BoardOperationError, apply_operations
from backend.app.board_content import sample_board


def _base_board() -> dict:
    return sample_board()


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


NEW_CARD = {"id": "card-new", "title": "New", "details": ""}


def test_create_at_index() -> None:
    operation = {
        "type": "create",
        "column_id": "col-backlog",
        "card": NEW_CARD,
        "target_index": 0,
    }
    result = apply_operations(_base_board(), [operation])
    assert result["columns"][0]["cardIds"] == ["card-new", "card-1", "card-2"]


def test_edit_details_keeps_title() -> None:
    operation = {"type": "edit", "card_id": "card-1", "details": "Changed"}
    card = apply_operations(_base_board(), [operation])["cards"]["card-1"]
    assert card == {**sample_board()["cards"]["card-1"], "details": "Changed"}


@pytest.mark.parametrize(
    "operation",
    [
        {"type": "archive"},
        {"type": "create", "column_id": "col-backlog"},
        {"type": "create", "column_id": "missing", "card": NEW_CARD},
        {"type": "create", "column_id": "col-backlog", "card": {**NEW_CARD, "id": " "}},
        {"type": "create", "column_id": "col-backlog", "card": {**NEW_CARD, "id": "card-1"}},
        {"type": "create", "column_id": "col-backlog", "card": {**NEW_CARD, "title": " "}},
        {"type": "create", "column_id": "col-backlog", "card": {**NEW_CARD, "details": None}},
        {"type": "move", "card_id": "card-1"},
        {"type": "move", "card_id": "card-1", "target_column_id": "missing"},
        {"type": "edit", "card_id": "missing", "title": "New"},
        {"type": "edit", "card_id": "card-1"},
        {"type": "edit", "card_id": "card-1", "title": " "},
        {"type": "delete", "card_id": "missing"},
    ],
)
def test_invalid_operations_leave_the_board_unchanged(operation: dict) -> None:
    board = _base_board()
    valid = {"type": "move", "card_id": "card-2", "target_column_id": "col-done"}
    with pytest.raises(BoardOperationError):
        apply_operations(board, [valid, operation])
    assert board == sample_board()


def test_move_rejects_a_card_that_is_in_no_column() -> None:
    board = _base_board()
    board["columns"][0]["cardIds"].remove("card-1")
    with pytest.raises(BoardOperationError):
        apply_operations(
            board, [{"type": "move", "card_id": "card-1", "target_column_id": "col-done"}]
        )


def test_edit_clears_fields_with_empty_values() -> None:
    board = _base_board()
    board["cards"]["card-1"].update(due_date="2027-01-31", assignee="user", labels=["a"])
    operation = {"type": "edit", "card_id": "card-1", "due_date": "", "assignee": "", "labels": []}
    card = apply_operations(board, [operation])["cards"]["card-1"]
    assert (card["due_date"], card["assignee"], card["labels"]) == (None, None, [])
    assert card["title"] == "Align roadmap themes"
