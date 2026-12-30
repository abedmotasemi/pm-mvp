import json
import os
import time
from datetime import date
from typing import Any

import httpx

OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4.1-mini")
MAX_HISTORY_MESSAGES = 10

SYSTEM_MESSAGE = (
    "You are a project-management assistant. Return strictly valid JSON that matches "
    "the provided schema. Use operations only when needed. Set fields an operation "
    "does not use to null. Fields per operation: "
    "create: column_id, card (with a new unique id), optional target_index. "
    "move: card_id, target_column_id, optional target_index. "
    "edit: card_id, plus the fields to change (null leaves a field unchanged; an empty "
    "string clears due_date or assignee, and an empty list clears labels). "
    "delete: card_id. "
    "Dates are YYYY-MM-DD; work out relative dates from today. "
    "An assignee must be the username of one of the members. "
    "Always use ids from the board, and briefly tell the user what you did in assistant_message."
)


def _strict_object(properties: dict[str, Any], *, nullable: bool = False) -> dict[str, Any]:
    """OpenAI strict mode requires every property to be listed as required."""
    return {
        "type": ["object", "null"] if nullable else "object",
        "additionalProperties": False,
        "properties": properties,
        "required": list(properties),
    }


_NULLABLE_STRING = {"type": ["string", "null"]}

_OPTIONAL_CARD_FIELDS = {
    "priority": {"type": ["string", "null"], "enum": ["none", "low", "medium", "high", None]},
    "due_date": _NULLABLE_STRING,
    "labels": {"type": ["array", "null"], "items": {"type": "string"}},
    "assignee": _NULLABLE_STRING,
}

RESPONSE_SCHEMA = _strict_object(
    {
        "assistant_message": {"type": "string"},
        "operations": {
            "type": "array",
            "items": _strict_object(
                {
                    "type": {"type": "string", "enum": ["create", "move", "edit", "delete"]},
                    "column_id": _NULLABLE_STRING,
                    "card": _strict_object(
                        {
                            "id": {"type": "string"},
                            "title": {"type": "string"},
                            "details": {"type": "string"},
                            **_OPTIONAL_CARD_FIELDS,
                        },
                        nullable=True,
                    ),
                    "card_id": _NULLABLE_STRING,
                    "target_column_id": _NULLABLE_STRING,
                    "target_index": {"type": ["integer", "null"]},
                    "title": _NULLABLE_STRING,
                    "details": _NULLABLE_STRING,
                    **_OPTIONAL_CARD_FIELDS,
                }
            ),
        },
    }
)


class AIError(Exception):
    """Base class for errors that are reported to the user."""


class AIConfigError(AIError):
    pass


class AIAuthError(AIError):
    pass


class AIRequestError(AIError):
    pass


class AITransientError(Exception):
    """A temporary failure worth retrying. Never leaves this module."""


class OpenAIClient:
    def __init__(
        self,
        *,
        base_url: str | None = None,
        timeout_seconds: float = 20.0,
        max_retries: int = 2,
        retry_backoff_seconds: float = 1.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        configured_base_url = base_url or os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
        self.base_url = configured_base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.retry_backoff_seconds = retry_backoff_seconds
        self.transport = transport

    def connectivity_test(self, prompt: str = "2+2") -> dict[str, Any]:
        text = self._complete([{"role": "user", "content": prompt}])
        return {"model": OPENAI_MODEL, "prompt": prompt, "response_text": text}

    def board_chat_response(
        self,
        *,
        board: dict,
        question: str,
        history: list[dict[str, str]],
    ) -> dict[str, Any]:
        prompt = {
            "today": date.today().isoformat(),
            "members": board["members"],
            "board": {"columns": board["columns"], "cards": board["cards"]},
            "question": question,
        }
        content = self._complete(
            [
                {"role": "system", "content": SYSTEM_MESSAGE},
                *history[-MAX_HISTORY_MESSAGES:],
                {"role": "user", "content": json.dumps(prompt)},
            ],
            response_format={
                "type": "json_schema",
                "json_schema": {
                    "name": "board_assistant_response",
                    "schema": RESPONSE_SCHEMA,
                    "strict": True,
                },
            },
        )

        try:
            parsed = json.loads(content)
        except json.JSONDecodeError as exc:
            raise AIRequestError("AI structured response was not valid JSON") from exc
        if not isinstance(parsed, dict):
            raise AIRequestError("AI structured response was not a JSON object")
        return parsed

    def _api_key(self) -> str:
        api_key = os.getenv("OPENAI_API_KEY")
        if "openrouter.ai" in self.base_url:
            api_key = os.getenv("OPENROUTER_API_KEY") or api_key
        if not api_key:
            raise AIConfigError("OPENAI_API_KEY/OPENROUTER_API_KEY is not set")
        return api_key

    def _headers(self) -> dict[str, str]:
        headers = {"Authorization": f"Bearer {self._api_key()}"}
        if "openrouter.ai" in self.base_url:
            headers["HTTP-Referer"] = os.getenv("OPENROUTER_SITE_URL", "http://localhost:8000")
            headers["X-Title"] = os.getenv("OPENROUTER_APP_NAME", "pm-mvp")
        return headers

    def _complete(self, messages: list[dict[str, str]], **options: Any) -> str:
        """Request a chat completion, retrying temporary failures, and return its text."""
        payload = {"model": OPENAI_MODEL, "messages": messages, "temperature": 0, **options}
        headers = self._headers()

        for attempt in range(self.max_retries + 1):
            try:
                return self._request(headers, payload)
            except (AITransientError, httpx.RequestError) as exc:
                if attempt == self.max_retries:
                    raise AIRequestError(f"AI request failed: {exc}") from exc
                time.sleep(self.retry_backoff_seconds * (2**attempt))

        raise AssertionError("unreachable")

    def _request(self, headers: dict[str, str], payload: dict[str, Any]) -> str:
        with httpx.Client(timeout=self.timeout_seconds, transport=self.transport) as client:
            response = client.post(
                f"{self.base_url}/chat/completions", headers=headers, json=payload
            )

        if response.status_code in {401, 403}:
            raise AIAuthError("AI provider authentication failed")

        if response.status_code >= 400:
            code, detail = _extract_error(response)
            # An exhausted balance is also a 429, but retrying cannot fix it.
            if response.status_code >= 500 or (
                response.status_code == 429 and code != "insufficient_quota"
            ):
                raise AITransientError(f"temporary error, status {response.status_code}")
            raise AIRequestError(
                f"AI request failed with status {response.status_code}: {detail}"
            )

        try:
            content = response.json()["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise AIRequestError("AI provider returned an unexpected response") from exc

        if not isinstance(content, str) or not content.strip():
            raise AIRequestError("AI provider returned an empty response")
        return content.strip()


def _extract_error(response: httpx.Response) -> tuple[str | None, str]:
    try:
        error = response.json()["error"]
        return error.get("type"), str(error["message"])[:300]
    except (ValueError, KeyError, TypeError, AttributeError):
        return None, response.text[:300] or "unknown error"


openai_client = OpenAIClient()
