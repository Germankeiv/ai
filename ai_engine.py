"""Local-model chat client. No cloud API key is required."""
from __future__ import annotations
from typing import Iterable
import requests


class AIEngineError(RuntimeError):
    pass


class OllamaClient:
    def __init__(self, base_url: str, model: str, timeout: int = 120):
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.timeout = timeout

    def chat(self, messages: Iterable[dict[str, str]]) -> str:
        payload = {"model": self.model, "messages": list(messages), "stream": False}
        try:
            response = requests.post(f"{self.base_url}/api/chat", json=payload, timeout=self.timeout)
        except requests.ConnectionError as exc:
            raise AIEngineError("Cannot reach Ollama. Install and start Ollama, then download a model.") from exc
        except requests.Timeout as exc:
            raise AIEngineError("The local model took too long to respond.") from exc
        if response.status_code == 404:
            raise AIEngineError(f"Model '{self.model}' was not found. Run: ollama pull {self.model}")
        try:
            response.raise_for_status()
            return response.json()["message"]["content"].strip()
        except (requests.HTTPError, ValueError, KeyError) as exc:
            detail = response.text[:500] if response.text else str(exc)
            raise AIEngineError(f"Ollama returned an unexpected response: {detail}") from exc
