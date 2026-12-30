"""Describes what changed between two versions of a board, for the activity log."""


def _columns_by_card(board: dict) -> dict[str, dict]:
    return {card_id: column for column in board["columns"] for card_id in column["cardIds"]}


def describe_changes(before: dict, after: dict) -> list[str]:
    messages = []
    for old, new in zip(before["columns"], after["columns"], strict=True):
        if old["title"] != new["title"]:
            messages.append(f'renamed column "{old["title"]}" to "{new["title"]}"')

    old_columns = _columns_by_card(before)
    new_columns = _columns_by_card(after)
    for card_id, card in after["cards"].items():
        column = new_columns[card_id]
        old_card = before["cards"].get(card_id)
        if old_card is None:
            messages.append(f'added "{card["title"]}" to {column["title"]}')
            continue
        if old_columns[card_id]["id"] != column["id"]:
            messages.append(f'moved "{card["title"]}" to {column["title"]}')
        if card != old_card:
            messages.append(f'edited "{card["title"]}"')

    for card_id, card in before["cards"].items():
        if card_id not in after["cards"]:
            messages.append(f'removed "{card["title"]}"')
    return messages
