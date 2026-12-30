import pytest
from fastapi.testclient import TestClient

from backend.app.ai.client import AIAuthError, openai_client


def test_ai_connectivity_requires_authentication(anonymous: TestClient) -> None:
    response = anonymous.get("/api/ai/connectivity")
    assert response.status_code == 401


def test_ai_connectivity_missing_api_key(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)

    response = client.get("/api/ai/connectivity")

    assert response.status_code == 500
    assert "OPENAI_API_KEY" in response.json()["detail"]


def test_ai_connectivity_invalid_api_key_error_path(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fake_connectivity_test(prompt: str) -> dict:
        raise AIAuthError("OpenAI authentication failed")

    monkeypatch.setattr(openai_client, "connectivity_test", fake_connectivity_test)

    response = client.get("/api/ai/connectivity")

    assert response.status_code == 502
    assert response.json()["detail"] == "OpenAI authentication failed"


def test_ai_connectivity_success_path(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def fake_connectivity_test(prompt: str) -> dict:
        assert prompt == "2+2"
        return {
            "model": "gpt-4.1-mini",
            "prompt": prompt,
            "response_text": "4",
        }

    monkeypatch.setattr(openai_client, "connectivity_test", fake_connectivity_test)

    response = client.get("/api/ai/connectivity")

    assert response.status_code == 200
    payload = response.json()
    assert payload["ok"] is True
    assert payload["response_text"] == "4"
