"""The fixed columns, and the content a new board starts with."""

from copy import deepcopy

COLUMNS = [
    ("col-backlog", "Backlog"),
    ("col-discovery", "Discovery"),
    ("col-progress", "In Progress"),
    ("col-review", "Review"),
    ("col-done", "Done"),
]
COLUMN_IDS = [column_id for column_id, _ in COLUMNS]
DONE_COLUMN_ID = "col-done"

# Every card field except id, title and details, with its value when not set.
CARD_DEFAULTS = {
    "priority": "none",
    "due_date": None,
    "labels": [],
    "assignee": None,
    "checklist": [],
}

_SAMPLE_CARDS = [
    ("col-backlog", "Align roadmap themes", "Draft quarterly themes with impact statements and metrics."),
    ("col-backlog", "Gather customer signals", "Review support tags, sales notes, and churn feedback."),
    ("col-discovery", "Prototype analytics view", "Sketch initial dashboard layout and key drill-downs."),
    ("col-progress", "Refine status language", "Standardize column labels and tone across the board."),
    ("col-progress", "Design card layout", "Add hierarchy and spacing for scanning dense lists."),
    ("col-review", "QA micro-interactions", "Verify hover, focus, and loading states."),
    ("col-done", "Ship marketing page", "Final copy approved and asset pack delivered."),
    ("col-done", "Close onboarding sprint", "Document release notes and share internally."),
]


def with_card_defaults(card: dict) -> dict:
    return {**deepcopy(CARD_DEFAULTS), **card}


def blank_board() -> dict:
    return {
        "columns": [{"id": id_, "title": title, "cardIds": []} for id_, title in COLUMNS],
        "cards": {},
    }


def sample_board() -> dict:
    board = blank_board()
    columns = {column["id"]: column for column in board["columns"]}
    for number, (column_id, title, details) in enumerate(_SAMPLE_CARDS, start=1):
        card_id = f"card-{number}"
        columns[column_id]["cardIds"].append(card_id)
        board["cards"][card_id] = with_card_defaults(
            {"id": card_id, "title": title, "details": details}
        )
    return board
