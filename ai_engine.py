"""Local-model chat client with bounded, allowlisted Ollama tool calls."""
from __future__ import annotations

from typing import Callable, Iterable
import json
import threading

import requests


class AIEngineError(RuntimeError):
    pass


class AIEngineCancelled(AIEngineError):
    pass


class OllamaClient:
    MAX_TOOL_ROUNDS = 4
    MAX_TOOL_CALLS = 8

    def __init__(self, base_url: str, model: str, timeout: int = 120):
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.timeout = timeout

    def _request(self, payload: dict, cancel_event: threading.Event | None) -> dict:
        try:
            response = requests.post(
                f"{self.base_url}/api/chat", json=payload,
                timeout=(10, self.timeout), stream=True,
            )
        except requests.ConnectionError as exc:
            raise AIEngineError("Cannot reach Ollama. Install and start Ollama, then download a model.") from exc
        except requests.Timeout as exc:
            raise AIEngineError("The local model took too long to respond.") from exc

        if response.status_code == 404:
            response.close()
            raise AIEngineError(f"Model '{payload['model']}' was not found. Run: ollama pull {payload['model']}")

        final_message: dict = {}
        pieces: list[str] = []
        try:
            response.raise_for_status()
            for line in response.iter_lines():
                if cancel_event and cancel_event.is_set():
                    raise AIEngineCancelled("Response stopped.")
                if not line:
                    continue
                try:
                    packet = json.loads(line)
                except (ValueError, TypeError):
                    continue
                message = packet.get("message") or {}
                chunk = message.get("content", "")
                if chunk:
                    pieces.append(chunk)
                if packet.get("done"):
                    final_message = dict(message)
                    break
            if cancel_event and cancel_event.is_set():
                raise AIEngineCancelled("Response stopped.")
            if pieces:
                final_message["content"] = "".join(pieces)
            if not final_message:
                raise AIEngineError("The local model returned an empty response.")
            return final_message
        except requests.HTTPError as exc:
            detail = response.text[:500] if response.text else str(exc)
            raise AIEngineError(f"Ollama returned an error: {detail}") from exc
        finally:
            response.close()

    def chat(
        self,
        messages: Iterable[dict],
        cancel_event: threading.Event | None = None,
        *,
        model: str | None = None,
        tools: list[dict] | None = None,
        tool_executor: Callable[[str, dict], str] | None = None,
        on_tool: Callable[[str], None] | None = None,
    ) -> str:
        selected_model = model or self.model
        history = [dict(message) for message in messages]
        tool_calls_used = 0

        for round_number in range(self.MAX_TOOL_ROUNDS + 1):
            if cancel_event and cancel_event.is_set():
                raise AIEngineCancelled("Response stopped.")
            payload = {"model": selected_model, "messages": history, "stream": True}
            if tools and tool_executor and round_number < self.MAX_TOOL_ROUNDS:
                payload["tools"] = tools

            message = self._request(payload, cancel_event)
            calls = message.get("tool_calls") or []
            if not calls:
                answer = str(message.get("content", "")).strip()
                if not answer:
                    raise AIEngineError("The local model returned an empty response.")
                return answer

            if not tools or not tool_executor:
                raise AIEngineError("The model requested a tool, but no tools are enabled.")
            if tool_calls_used + len(calls) > self.MAX_TOOL_CALLS:
                raise AIEngineError("The assistant reached the safe limit for tool calls in one message.")

            history.append({"role": "assistant", "content": message.get("content", ""), "tool_calls": calls})
            for call in calls:
                if cancel_event and cancel_event.is_set():
                    raise AIEngineCancelled("Response stopped.")
                function = call.get("function") or {}
                name = function.get("name", "")
                arguments = function.get("arguments") or {}
                if not isinstance(arguments, dict):
                    arguments = {}
                if on_tool:
                    on_tool(f"Reading workspace: {name}…")
                result = tool_executor(name, arguments)
                history.append({"role": "tool", "name": name, "content": result})
                tool_calls_used += 1

        raise AIEngineError("The assistant could not finish after the allowed tool-use steps.")
