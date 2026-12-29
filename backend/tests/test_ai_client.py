import pytest

from backend.app.ai_client import (
    AIConfigError,
    AITransientError,
    OpenAIClient,
)


def test_connectivity_requires_api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    client = OpenAIClient()

    with pytest.raises(AIConfigError):
        client.connectivity_test("2+2")


def test_connectivity_retries_then_succeeds(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    client = OpenAIClient(max_retries=2, retry_backoff_seconds=0)

    calls = {"count": 0}

    def fake_responses_completion(api_key: str, prompt: str) -> str:
        calls["count"] += 1
        if calls["count"] == 1:
            raise AITransientError("temporary failure")
        return "4"

    monkeypatch.setattr(client, "_responses_completion", fake_responses_completion)

    result = client.connectivity_test("2+2")

    assert calls["count"] == 2
    assert result["response_text"] == "4"
