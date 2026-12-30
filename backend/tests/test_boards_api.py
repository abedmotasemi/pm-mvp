from collections.abc import Callable
from copy import deepcopy

import pytest
from fastapi.testclient import TestClient

Register = Callable[[str], TestClient]


def _url(board: dict, path: str = "") -> str:
    return f"/api/boards/{board['id']}{path}"


def _share(client: TestClient, board: dict, username: str, role: str) -> None:
    response = client.put(_url(board, f"/members/{username}"), json={"role": role})
    assert response.status_code == 200


def _messages(client: TestClient, board: dict) -> list[str]:
    return [entry["message"] for entry in client.get(_url(board, "/activity")).json()]


# Boards


def test_every_route_requires_sign_in(anonymous: TestClient, board: dict) -> None:
    requests = [
        ("GET", "/api/boards"),
        ("POST", "/api/boards"),
        ("GET", "/api/tasks"),
        ("GET", "/api/search?q=text"),
        ("PUT", _url(board, "/owner")),
        ("POST", _url(board, "/copy")),
        *[(method, _url(board)) for method in ("GET", "PUT", "PATCH", "DELETE")],
        ("PUT", _url(board, "/members/ann")),
        ("DELETE", _url(board, "/members/ann")),
        ("GET", _url(board, "/activity")),
        ("GET", _url(board, "/cards/card-1/comments")),
        ("POST", _url(board, "/cards/card-1/comments")),
        ("DELETE", _url(board, "/comments/1")),
        ("POST", _url(board, "/chat")),
    ]
    for method, url in requests:
        assert anonymous.request(method, url, json={}).status_code == 401, (method, url)


def test_create_list_and_delete_boards(client: TestClient, board: dict) -> None:
    created = client.post("/api/boards", json={"name": " Launch ", "description": "Q1"})
    assert created.status_code == 201
    launch = created.json()
    assert (launch["name"], launch["role"], launch["cards"]) == ("Launch", "owner", {})
    assert len(launch["columns"]) == 5

    listed = {item["name"]: item for item in client.get("/api/boards").json()}
    assert set(listed) == {"Launch", "My board"}
    assert listed["My board"]["card_count"] == 8
    assert listed["My board"]["done_count"] == 2
    assert listed["Launch"]["owner"] == "user"

    assert client.delete(_url(launch)).status_code == 204
    assert client.get(_url(launch)).status_code == 404
    assert client.get(_url(board)).status_code == 200


@pytest.mark.parametrize("name", ["", "   ", "x" * 101])
def test_board_name_is_validated(client: TestClient, name: str) -> None:
    assert client.post("/api/boards", json={"name": name}).status_code == 422


def test_rename_and_archive(client: TestClient, board: dict) -> None:
    changes = {"name": "Renamed", "description": "New"}
    updated = client.patch(_url(board), json=changes).json()
    assert (updated["name"], updated["description"]) == ("Renamed", "New")

    assert client.patch(_url(board), json={"is_archived": True}).json()["is_archived"] is True
    assert client.put(_url(board), json=board).status_code == 403
    comment = client.post(_url(board, "/cards/card-1/comments"), json={"body": "Hi"})
    assert comment.status_code == 403
    assert client.post(_url(board, "/chat"), json={"question": "Hi"}).status_code == 403

    client.patch(_url(board), json={"is_archived": False})
    assert client.put(_url(board), json=board).status_code == 200
    assert "archived the board" in _messages(client, board)


def test_copy_is_private_and_independent(
    client: TestClient, board: dict, register: Register
) -> None:
    ann = register("ann")
    assert ann.post(_url(board, "/copy")).status_code == 404
    _share(client, board, "ann", "viewer")
    board["cards"]["card-1"].update(assignee="user", labels=["kept"])
    client.put(_url(board), json=board)
    client.patch(_url(board), json={"name": "x" * 100})

    copy = ann.post(_url(board, "/copy")).json()
    assert copy["name"] == "Copy of " + "x" * 92
    assert (copy["role"], len(copy["members"]), copy["is_archived"]) == ("owner", 1, False)
    assert copy["columns"] == board["columns"]
    assert copy["cards"]["card-1"] == {**board["cards"]["card-1"], "assignee": None}
    assert client.get(_url(copy)).status_code == 404

    copy["columns"][0]["title"] = "Changed"
    assert ann.put(_url(copy), json=copy).status_code == 200
    assert client.get(_url(board)).json()["columns"] == board["columns"]


# Content


def test_put_persists_all_card_fields(client: TestClient, board: dict) -> None:
    board["columns"][0]["title"] = "Planned"
    board["cards"]["card-1"].update(
        priority="high",
        due_date="2027-01-31",
        labels=["design", "urgent"],
        assignee="user",
        checklist=[{"id": "a", "text": "First step", "done": True}],
    )
    saved = client.put(_url(board), json=board).json()
    assert saved["cards"] == board["cards"]
    assert client.get(_url(board)).json() == saved
    assert saved["columns"][0]["title"] == "Planned"


def _in_two_columns(board: dict) -> None:
    board["columns"][1]["cardIds"].append("card-1")


def _unknown_card(board: dict) -> None:
    board["columns"][0]["cardIds"].append("card-missing")


def _orphan_card(board: dict) -> None:
    board["columns"][0]["cardIds"].remove("card-1")


def _missing_columns(board: dict) -> None:
    board["cards"] = {}
    board["columns"] = []


def _duplicate_column_id(board: dict) -> None:
    board["columns"][1]["id"] = "col-backlog"


def _mismatched_card_id(board: dict) -> None:
    board["cards"]["card-1"]["id"] = "card-9"


def _long_title(board: dict) -> None:
    board["cards"]["card-1"]["title"] = "x" * 201


def _bad_priority(board: dict) -> None:
    board["cards"]["card-1"]["priority"] = "huge"


def _bad_date(board: dict) -> None:
    board["cards"]["card-1"]["due_date"] = "2027-02-30"


def _assigned_to_a_stranger(board: dict) -> None:
    board["cards"]["card-1"]["assignee"] = "stranger"


@pytest.mark.parametrize(
    "corrupt",
    [
        _in_two_columns,
        _unknown_card,
        _orphan_card,
        _missing_columns,
        _duplicate_column_id,
        _mismatched_card_id,
        _long_title,
        _bad_priority,
        _bad_date,
        _assigned_to_a_stranger,
    ],
)
def test_put_rejects_invalid_boards(
    client: TestClient, board: dict, corrupt: Callable[[dict], None]
) -> None:
    changed = deepcopy(board)
    corrupt(changed)
    assert client.put(_url(board), json=changed).status_code == 422
    assert client.get(_url(board)).json() == board


def test_put_rejects_a_stale_version(client: TestClient, board: dict) -> None:
    first = client.put(_url(board), json=board)
    assert first.json()["version"] == board["version"] + 1
    assert client.put(_url(board), json=board).status_code == 409
    assert client.put(_url(board), json=first.json()).status_code == 200


def test_activity_describes_changes(client: TestClient, board: dict) -> None:
    columns, cards = board["columns"], board["cards"]
    columns[0]["title"] = "Ideas"
    columns[0]["cardIds"] = ["card-2", "card-new"]
    columns[4]["cardIds"].append("card-1")
    cards["card-2"]["details"] = "Changed"
    cards["card-new"] = {"id": "card-new", "title": "Fresh", "details": ""}
    columns[1]["cardIds"].remove("card-3")
    del cards["card-3"]
    assert client.put(_url(board), json=board).status_code == 200

    assert sorted(_messages(client, board)) == [
        'added "Fresh" to Ideas',
        'edited "Gather customer signals"',
        'moved "Align roadmap themes" to Done',
        'removed "Prototype analytics view"',
        'renamed column "Backlog" to "Ideas"',
    ]


# Sharing


def test_boards_are_private_until_shared(
    client: TestClient, board: dict, register: Register
) -> None:
    ann = register("ann")
    assert ann.get(_url(board)).status_code == 404
    assert ann.put(_url(board), json=board).status_code == 404
    assert ann.get(_url(board, "/activity")).status_code == 404
    assert ann.get(_url(board, "/cards/card-1/comments")).status_code == 404

    _share(client, board, "ann", "viewer")
    assert ann.get(_url(board)).json()["role"] == "viewer"
    assert len(ann.get("/api/boards").json()) == 2


def test_viewers_read_editors_edit_and_owners_manage(
    client: TestClient, board: dict, register: Register
) -> None:
    ann = register("ann")

    def statuses() -> list[int]:
        current = client.get(_url(board)).json()
        return [
            ann.get(_url(board)).status_code,
            ann.put(_url(board), json=current).status_code,
            ann.post(_url(board, "/cards/card-1/comments"), json={"body": "Hi"}).status_code,
            ann.patch(_url(board), json={"name": "Mine"}).status_code,
            ann.put(_url(board, "/members/ann"), json={"role": "editor"}).status_code,
            ann.delete(_url(board)).status_code,
        ]

    _share(client, board, "ann", "viewer")
    assert statuses() == [200, 403, 403, 403, 403, 403]
    _share(client, board, "ann", "editor")
    assert statuses() == [200, 200, 201, 403, 403, 403]


def test_member_management_errors(client: TestClient, board: dict, register: Register) -> None:
    register("ann")
    members = _url(board, "/members")
    assert client.put(f"{members}/nobody", json={"role": "editor"}).status_code == 404
    assert client.put(f"{members}/ann", json={"role": "owner"}).status_code == 422
    assert client.put(f"{members}/user", json={"role": "viewer"}).status_code == 422
    assert client.delete(f"{members}/user").status_code == 422
    assert client.delete(f"{members}/ann").status_code == 404


def test_removing_a_member_unassigns_their_cards(
    client: TestClient, board: dict, register: Register
) -> None:
    ann = register("ann")
    _share(client, board, "ann", "editor")
    board["cards"]["card-1"]["assignee"] = "ann"
    saved = client.put(_url(board), json=board).json()

    assert client.delete(_url(board, "/members/ann")).status_code == 204
    current = client.get(_url(board)).json()
    assert current["cards"]["card-1"]["assignee"] is None
    assert current["version"] == saved["version"] + 1
    assert ann.get(_url(board)).status_code == 404


def test_member_can_leave_but_not_remove_others(
    client: TestClient, board: dict, register: Register
) -> None:
    ann = register("ann")
    register("bob")
    _share(client, board, "ann", "editor")
    _share(client, board, "bob", "viewer")
    assert ann.delete(_url(board, "/members/bob")).status_code == 403
    assert ann.delete(_url(board, "/members/ann")).status_code == 204
    names = [member["username"] for member in client.get(_url(board)).json()["members"]]
    assert names == ["user", "bob"]


def test_tasks_lists_assigned_cards_on_active_boards(
    client: TestClient, board: dict, register: Register
) -> None:
    ann = register("ann")
    _share(client, board, "ann", "editor")
    board["cards"]["card-1"]["assignee"] = "ann"
    board["cards"]["card-7"]["assignee"] = "ann"
    board["cards"]["card-2"]["assignee"] = "user"
    client.put(_url(board), json=board)

    tasks = ann.get("/api/tasks").json()
    assert [(task["card"]["id"], task["is_done"]) for task in tasks] == [
        ("card-1", False),
        ("card-7", True),
    ]
    assert tasks[0]["board_id"] == board["id"]

    client.patch(_url(board), json={"is_archived": True})
    assert ann.get("/api/tasks").json() == []


def test_transfer_ownership(client: TestClient, board: dict, register: Register) -> None:
    ann = register("ann")
    owner = _url(board, "/owner")
    for username in ("ann", "user", "nobody"):
        assert client.put(owner, json={"username": username}).status_code == 422

    _share(client, board, "ann", "viewer")
    assert ann.put(owner, json={"username": "ann"}).status_code == 403
    assert client.put(owner, json={"username": "ann"}).status_code == 204

    roles = {m["username"]: m["role"] for m in ann.get(_url(board)).json()["members"]}
    assert roles == {"ann": "owner", "user": "editor"}
    assert client.delete(_url(board)).status_code == 403
    assert client.delete(_url(board, "/members/user")).status_code == 204
    assert ann.delete(_url(board)).status_code == 204


def test_search_covers_only_the_users_own_active_boards(
    client: TestClient, board: dict, register: Register
) -> None:
    board["cards"]["card-1"]["labels"] = ["Zebra"]
    board["cards"]["card-2"]["details"] = "A zebra crossing"
    client.put(_url(board), json=board)

    def search(who: TestClient, text: str) -> list[str]:
        return [found["card"]["id"] for found in who.get("/api/search", params={"q": text}).json()]

    assert search(client, " ZEBRA ") == ["card-1", "card-2"]
    assert search(client, "roadmap themes") == ["card-1"]
    assert search(register("ann"), "zebra") == []
    assert client.get("/api/search?q=z").status_code == 422
    client.patch(_url(board), json={"is_archived": True})
    assert search(client, "zebra") == []


# Comments


def test_comments(client: TestClient, board: dict, register: Register) -> None:
    ann = register("ann")
    _share(client, board, "ann", "editor")
    url = _url(board, "/cards/card-1/comments")
    mine = client.post(url, json={"body": " Looks good "}).json()
    theirs = ann.post(url, json={"body": "Agreed"}).json()

    listed = client.get(url).json()
    assert [(item["username"], item["body"]) for item in listed] == [
        ("user", "Looks good"),
        ("ann", "Agreed"),
    ]
    assert client.get(_url(board, "/cards/card-2/comments")).json() == []
    assert client.post(url, json={"body": " "}).status_code == 422
    missing = client.post(_url(board, "/cards/nope/comments"), json={"body": "Hi"})
    assert missing.status_code == 404

    assert ann.delete(_url(board, f"/comments/{mine['id']}")).status_code == 403
    assert client.delete(_url(board, f"/comments/{theirs['id']}")).status_code == 204
    assert client.delete(_url(board, f"/comments/{theirs['id']}")).status_code == 404
    assert len(client.get(url).json()) == 1


def test_comment_of_another_board_cannot_be_deleted(
    client: TestClient, board: dict, register: Register
) -> None:
    comment = client.post(_url(board, "/cards/card-1/comments"), json={"body": "Hi"}).json()
    ann = register("ann")
    own_board = ann.get("/api/boards").json()[0]
    assert ann.delete(_url(own_board, f"/comments/{comment['id']}")).status_code == 404


def test_removing_a_card_removes_its_comments(client: TestClient, board: dict) -> None:
    url = _url(board, "/cards/card-1/comments")
    client.post(url, json={"body": "Hi"})
    del board["cards"]["card-1"]
    board["columns"][0]["cardIds"].remove("card-1")
    assert client.put(_url(board), json=board).status_code == 200
    assert client.get(url).json() == []
