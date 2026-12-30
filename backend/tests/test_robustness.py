"""Unusual input and simultaneous requests."""

from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy

import pytest
from fastapi.testclient import TestClient

HUGE = 2**70


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("GET", f"/api/boards/{HUGE}", None),
        ("DELETE", f"/api/boards/{HUGE}", None),
        ("GET", f"/api/boards/{HUGE}/activity", None),
        ("DELETE", f"/api/boards/1/comments/{HUGE}", None),
    ],
)
def test_huge_ids_are_client_errors(
    client: TestClient, method: str, path: str, body: dict | None
) -> None:
    assert client.request(method, path, json=body).status_code in {404, 422}


def test_unpaired_surrogates_are_client_errors(anonymous: TestClient) -> None:
    for path in ("/api/login", "/api/register"):
        response = anonymous.post(
            path,
            content=b'{"username": "someone", "password": "long-enough\\ud800"}',
            headers={"Content-Type": "application/json"},
        )
        assert response.status_code == 422
        assert "long-enough" not in response.text


def test_only_one_of_many_simultaneous_saves_wins(client: TestClient, board: dict) -> None:
    def save(number: int) -> int:
        mine = deepcopy(board)
        mine["columns"][0]["title"] = f"Title {number}"
        return client.put(f"/api/boards/{board['id']}", json=mine).status_code

    with ThreadPoolExecutor(8) as pool:
        statuses = list(pool.map(save, range(16)))

    assert sorted(statuses) == [200] + [409] * 15
    assert client.get(f"/api/boards/{board['id']}").json()["version"] == board["version"] + 1


def test_simultaneous_registrations_create_one_account(anonymous: TestClient) -> None:
    def register(_: int) -> int:
        payload = {"username": "ann", "password": "long-enough"}
        return anonymous.post("/api/register", json=payload).status_code

    with ThreadPoolExecutor(8) as pool:
        assert sorted(pool.map(register, range(8))) == [201] + [409] * 7
