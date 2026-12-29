import os
import time
import json
from typing import Any

import httpx

OPENAI_MODEL = os.getenv("OPENAI_MODEL", "openai/gpt-oss-120b")


class AIConfigError(Exception):
    pass


class AIAuthError(Exception):
    pass


class AIRequestError(Exception):
    pass


class AITransientError(Exception):
    pass


class OpenAIClient:
    def __init__(
        self,
        *,
        base_url: str | None = None,
        timeout_seconds: float = 20.0,
        max_retries: int = 2,
        retry_backoff_seconds: float = 1.0,
    ) -> None:
        configured_base_url = base_url or os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
        self.base_url = configured_base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.retry_backoff_seconds = retry_backoff_seconds

    def _api_key(self) -> str:
        if "openrouter.ai" in self.base_url:
            return os.getenv("OPENROUTER_API_KEY") or os.getenv("OPENAI_API_KEY") or ""
        return os.getenv("OPENAI_API_KEY") or ""

    def _headers(self, api_key: str) -> dict[str, str]:
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

        if "openrouter.ai" in self.base_url:
            headers["HTTP-Referer"] = os.getenv("OPENROUTER_SITE_URL", "http://localhost:8000")
            headers["X-Title"] = os.getenv("OPENROUTER_APP_NAME", "pm-mvp")

        return headers

    def connectivity_test(self, prompt: str = "2+2") -> dict[str, Any]:
        api_key = self._api_key()
        if not api_key:
            raise AIConfigError("OPENAI_API_KEY/OPENROUTER_API_KEY is not set")

        last_error: Exception | None = None

        for attempt in range(self.max_retries + 1):
            try:
                try:
                    response_text = self._responses_completion(api_key, prompt)
                except AIRequestError:
                    response_text = self._chat_completion(api_key, prompt)
                return {
                    "model": OPENAI_MODEL,
                    "prompt": prompt,
                    "response_text": response_text,
                }
            except AIAuthError:
                raise
            except (AITransientError, httpx.RequestError, httpx.TimeoutException) as exc:
                last_error = exc
                if attempt < self.max_retries:
                    backoff = self.retry_backoff_seconds * (2**attempt)
                    time.sleep(backoff)
                    continue
                break

        if last_error:
            raise AIRequestError(f"OpenAI connectivity failed: {last_error}") from last_error
        raise AIRequestError("OpenAI connectivity failed with an unknown error")

    def board_chat_response(
        self,
        *,
        board: dict,
        question: str,
        history: list[dict[str, str]],
    ) -> dict[str, Any]:
        api_key = self._api_key()
        if not api_key:
            raise AIConfigError("OPENAI_API_KEY/OPENROUTER_API_KEY is not set")

        system_message = (
            "You are a project-management assistant. Return strictly valid JSON that matches "
            "the provided schema. Use operations only when needed. Set fields an operation "
            "does not use to null. Fields per operation: "
            "create: column_id, card (with a new unique id), optional target_index. "
            "move: card_id, target_column_id, optional target_index. "
            "edit: card_id, plus title and/or details (null leaves a field unchanged). "
            "delete: card_id. "
            "Always use ids from the board, and briefly tell the user what you did in assistant_message."
        )

        payload_object = {
            "board": board,
            "question": question,
            "history": history,
        }

        messages: list[dict[str, str]] = [{"role": "system", "content": system_message}]
        for item in history:
            role = item.get("role", "user")
            content = item.get("content", "")
            if role in {"user", "assistant"} and isinstance(content, str):
                messages.append({"role": role, "content": content})

        messages.append(
            {
                "role": "user",
                "content": json.dumps(payload_object),
            }
        )

        last_error: Exception | None = None
        for attempt in range(self.max_retries + 1):
            try:
                return self._chat_completion_structured(api_key, messages)
            except AIAuthError:
                raise
            except (AITransientError, httpx.RequestError, httpx.TimeoutException) as exc:
                last_error = exc
                if attempt < self.max_retries:
                    backoff = self.retry_backoff_seconds * (2**attempt)
                    time.sleep(backoff)
                    continue
                break

        if last_error:
            raise AIRequestError(f"OpenAI board chat failed: {last_error}") from last_error
        raise AIRequestError("OpenAI board chat failed with an unknown error")

    def _responses_completion(self, api_key: str, prompt: str) -> str:
        url = f"{self.base_url}/responses"
        headers = self._headers(api_key)
        payload = {
            "model": OPENAI_MODEL,
            "input": prompt,
            "temperature": 0,
        }

        with httpx.Client(timeout=self.timeout_seconds) as client:
            response = client.post(url, headers=headers, json=payload)

        if response.status_code in {401, 403}:
            raise AIAuthError("OpenAI authentication failed")

        if response.status_code in {429} or response.status_code >= 500:
            raise AITransientError(
                f"OpenAI transient error status: {response.status_code}"
            )

        if response.status_code >= 400:
            error_detail = _extract_error_detail(response)
            raise AIRequestError(
                f"OpenAI request failed with status {response.status_code}: {error_detail}"
            )

        data = response.json()
        output_text = str(data.get("output_text", "")).strip()
        if output_text:
            return output_text

        for item in data.get("output", []):
            for content_item in item.get("content", []):
                text = str(content_item.get("text", "")).strip()
                if text:
                    return text

        raise AIRequestError("OpenAI returned an empty response")

    def _chat_completion(self, api_key: str, prompt: str) -> str:
        url = f"{self.base_url}/chat/completions"
        headers = self._headers(api_key)
        payload = {
            "model": OPENAI_MODEL,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": 0,
        }

        with httpx.Client(timeout=self.timeout_seconds) as client:
            response = client.post(url, headers=headers, json=payload)

        if response.status_code in {401, 403}:
            raise AIAuthError("OpenAI authentication failed")

        if response.status_code in {429} or response.status_code >= 500:
            raise AITransientError(
                f"OpenAI transient error status: {response.status_code}"
            )

        if response.status_code >= 400:
            error_detail = _extract_error_detail(response)
            raise AIRequestError(
                f"OpenAI request failed with status {response.status_code}: {error_detail}"
            )

        data = response.json()
        message = (
            data.get("choices", [{}])[0]
            .get("message", {})
            .get("content", "")
            .strip()
        )

        if not message:
            raise AIRequestError("OpenAI returned an empty response")

        return message

    def _chat_completion_structured(
        self,
        api_key: str,
        messages: list[dict[str, str]],
    ) -> dict[str, Any]:
        url = f"{self.base_url}/chat/completions"
        headers = self._headers(api_key)
        payload = {
            "model": OPENAI_MODEL,
            "messages": messages,
            "temperature": 0,
            "response_format": {
                "type": "json_schema",
                "json_schema": {
                    "name": "board_assistant_response",
                    "schema": {
                        "type": "object",
                        "additionalProperties": False,
                        "properties": {
                            "assistant_message": {"type": "string"},
                            "operations": {
                                "type": "array",
                                "items": {
                                    "type": "object",
                                    "additionalProperties": False,
                                    "properties": {
                                        "type": {
                                            "type": "string",
                                            "enum": ["create", "move", "edit", "delete"],
                                        },
                                        "column_id": {"type": ["string", "null"]},
                                        "card": {
                                            "type": ["object", "null"],
                                            "additionalProperties": False,
                                            "properties": {
                                                "id": {"type": "string"},
                                                "title": {"type": "string"},
                                                "details": {"type": "string"},
                                            },
                                            "required": ["id", "title", "details"],
                                        },
                                        "card_id": {"type": ["string", "null"]},
                                        "target_column_id": {"type": ["string", "null"]},
                                        "target_index": {"type": ["integer", "null"]},
                                        "title": {"type": ["string", "null"]},
                                        "details": {"type": ["string", "null"]},
                                    },
                                    "required": [
                                        "type",
                                        "column_id",
                                        "card",
                                        "card_id",
                                        "target_column_id",
                                        "target_index",
                                        "title",
                                        "details",
                                    ],
                                },
                            },
                        },
                        "required": ["assistant_message", "operations"],
                    },
                    "strict": True,
                },
            },
        }

        with httpx.Client(timeout=self.timeout_seconds) as client:
            response = client.post(url, headers=headers, json=payload)

        if response.status_code in {401, 403}:
            raise AIAuthError("OpenAI authentication failed")

        if response.status_code in {429} or response.status_code >= 500:
            raise AITransientError(
                f"OpenAI transient error status: {response.status_code}"
            )

        if response.status_code >= 400:
            error_detail = _extract_error_detail(response)
            raise AIRequestError(
                f"OpenAI request failed with status {response.status_code}: {error_detail}"
            )

        data = response.json()
        message = data.get("choices", [{}])[0].get("message", {})
        content = message.get("content", "")

        if isinstance(content, str) and content.strip():
            try:
                parsed = json.loads(content)
            except json.JSONDecodeError as exc:
                raise AIRequestError("OpenAI structured response was not valid JSON") from exc
            if not isinstance(parsed, dict):
                raise AIRequestError("OpenAI structured response was not a JSON object")
            return parsed

        raise AIRequestError("OpenAI returned an empty structured response")


def _extract_error_detail(response: httpx.Response) -> str:
    try:
        payload = response.json()
    except ValueError:
        return response.text[:300] or "unknown error"

    if isinstance(payload, dict):
        error = payload.get("error")
        if isinstance(error, dict):
            message = error.get("message")
            if isinstance(message, str) and message.strip():
                return message.strip()

    return str(payload)[:300]
