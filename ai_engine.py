"""Local-model chat client. No cloud API key is required."""
from __future__ import annotations
from typing import Iterable
import json
import threading
import requests

class AIEngineError(RuntimeError):
    pass

class AIEngineCancelled(AIEngineError):
    pass

class OllamaClient:
    def __init__(self, base_url: str, model: str, timeout: int = 120):
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.timeout = timeout

    def chat(self, messages: Iterable[dict], cancel_event: threading.Event | None = None, *, model: str | None = None) -> str:
        selected_model = model or self.model
        payload = {"model": selected_model, "messages": list(messages), "stream": True}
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
            raise AIEngineError(f"Model '{selected_model}' was not found. Run: ollama pull {selected_model}")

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
                chunk = packet.get("message", {}).get("content", "")
                if chunk:
                    pieces.append(chunk)
                if packet.get("done"):
                    break
            if cancel_event and cancel_event.is_set():
                raise AIEngineCancelled("Response stopped.")
            answer = "".join(pieces).strip()
            if not answer:
                raise AIEngineError("The local model returned an empty response.")
            return answer
        except requests.HTTPError as exc:
            detail = response.text[:500] if response.text else str(exc)
            raise AIEngineError(f"Ollama returned an error: {detail}") from exc
        finally:
            response.close()
