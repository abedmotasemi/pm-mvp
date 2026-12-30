from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

Register = Callable[[str], TestClient]


def test_only_admins_manage_users(anonymous: TestClient, register: Register) -> None:
    ann = register("ann")
    new_user = {"username": "bob", "password": "long-enough"}
    for client, status in [(anonymous, 401), (ann, 403)]:
        assert client.get("/api/users").status_code == status
        assert client.post("/api/users", json=new_user).status_code == status
        assert client.patch("/api/users/ann", json={"is_admin": True}).status_code == status


def test_admin_creates_and_lists_users(client: TestClient, anonymous: TestClient) -> None:
    payload = {"username": "bob", "password": "long-enough", "is_admin": True}
    assert client.post("/api/users", json=payload).status_code == 201
    assert client.post("/api/users", json=payload).status_code == 409

    users = client.get("/api/users").json()
    assert [(user["username"], user["is_admin"]) for user in users] == [
        ("bob", True),
        ("user", True),
    ]
    anonymous.post("/api/login", json=payload)
    assert anonymous.get("/api/users").status_code == 200


def test_deactivated_user_is_signed_out_until_reactivated(
    client: TestClient, register: Register
) -> None:
    ann = register("ann")
    credentials = {"username": "ann", "password": "long-enough"}

    assert client.patch("/api/users/ann", json={"is_active": False}).json()["is_active"] is False
    assert ann.get("/api/boards").status_code == 401
    assert ann.post("/api/login", json=credentials).status_code == 401

    client.patch("/api/users/ann", json={"is_active": True})
    assert ann.post("/api/login", json=credentials).status_code == 200


def test_admin_resets_a_password(client: TestClient, register: Register) -> None:
    ann = register("ann")
    assert client.patch("/api/users/ann", json={"password": "reset-password"}).status_code == 200
    assert ann.get("/api/boards").status_code == 401
    login = ann.post("/api/login", json={"username": "ann", "password": "reset-password"})
    assert login.status_code == 200


@pytest.mark.parametrize("change", [{"is_admin": False}, {"is_active": False}])
def test_admin_cannot_lock_themselves_out(client: TestClient, change: dict) -> None:
    assert client.patch("/api/users/user", json=change).status_code == 422
    assert client.get("/api/users").status_code == 200


def test_update_unknown_user(client: TestClient) -> None:
    assert client.patch("/api/users/nobody", json={"is_admin": True}).status_code == 404
