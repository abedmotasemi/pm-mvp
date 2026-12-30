import json
from collections.abc import Callable

import httpx
import pytest

from backend.app.ai.client import (
    MAX_HISTORY_MESSAGES,
    RESPONSE_SCHEMA,
    AIAuthError,
    AIConfigError,
    AIRequestError,
    OpenAIClient,
)

BOARD = {"columns": [], "cards": {}, "members": [], "version": 1}
VALID_REPLY = {"assistant_message": "Done", "operations": []}


def _completion(content: str | None) -> httpx.Response:
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


def _client(handler: Callable[[httpx.Request], httpx.Response]) -> OpenAIClient:
    return OpenAIClient(
        base_url="https://api.test/v1",
        retry_backoff_seconds=0,
        transport=httpx.MockTransport(handler),
    )


@pytest.fixture(autouse=True)
def api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")


def test_requires_api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("OPENAI_API_KEY")
    with pytest.raises(AIConfigError):
        _client(lambda _: _completion("4")).connectivity_test("2+2")


def test_board_chat_request_and_reply() -> None:
    sent: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        sent.append(json.loads(request.content))
        return _completion(json.dumps(VALID_REPLY))

    history = [{"role": "user", "content": f"message-{i}."} for i in range(15)]
    result = _client(handler).board_chat_response(board=BOARD, question="Hi", history=history)

    assert result == VALID_REPLY
    # System message, recent history, then the question.
    assert len(sent[0]["messages"]) == MAX_HISTORY_MESSAGES + 2
    assert json.dumps(sent).count("message-14.") == 1


@pytest.mark.parametrize("status", [429, 500])
def test_retries_temporary_errors(status: int) -> None:
    replies = [httpx.Response(status), _completion("4")]
    result = _client(lambda _: replies.pop(0)).connectivity_test("2+2")
    assert result["response_text"] == "4"


def test_gives_up_after_max_retries() -> None:
    calls: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        raise httpx.ConnectTimeout("timed out")

    with pytest.raises(AIRequestError):
        _client(handler).connectivity_test("2+2")
    assert len(calls) == 3


@pytest.mark.parametrize(
    ("response", "error"),
    [
        (httpx.Response(401), AIAuthError),
        (
            httpx.Response(
                429, json={"error": {"type": "insufficient_quota", "message": "No credits"}}
            ),
            AIRequestError,
        ),
    ],
)
def test_does_not_retry_permanent_errors(
    response: httpx.Response, error: type[Exception]
) -> None:
    calls: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return response

    with pytest.raises(error):
        _client(handler).connectivity_test("2+2")
    assert len(calls) == 1


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(200, content=b"<html>"),
        httpx.Response(200, json={"choices": []}),
        httpx.Response(200, json=[]),
        _completion(None),
        _completion("not json"),
        _completion("[]"),
    ],
)
def test_rejects_malformed_replies(response: httpx.Response) -> None:
    with pytest.raises(AIRequestError):
        _client(lambda _: response).board_chat_response(board=BOARD, question="Hi", history=[])


def test_schema_follows_openai_strict_mode() -> None:
    def check(node: object) -> None:
        if isinstance(node, dict):
            if "properties" in node:
                assert sorted(node["required"]) == sorted(node["properties"])
                assert node["additionalProperties"] is False
            for value in node.values():
                check(value)

    check(RESPONSE_SCHEMA)


def test_openrouter_uses_its_own_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENROUTER_API_KEY", "router-key")
    sent: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        sent.append(request)
        return _completion("4")

    client = _client(handler)
    client.base_url = "https://openrouter.ai/api/v1"
    client.connectivity_test("2+2")

    assert sent[0].headers["Authorization"] == "Bearer router-key"
    assert "X-Title" in sent[0].headers
