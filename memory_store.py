"""Small, local, user-editable memory store. Never store credentials or payment data."""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Any


class MemoryStoreError(ValueError):
    pass


class MemoryStore:
    MAX_ENTRIES = 250
    MAX_VALUE_LENGTH = 2000
    SECRET_PATTERNS = (
        re.compile(r"(?i)\b(password|passwd|passcode|api[_ -]?key|access[_ -]?token|refresh[_ -]?token|secret)\b"),
        re.compile(r"\bsk-[A-Za-z0-9_-]{12,}\b"),
        re.compile(r"(?i)\b\d{13,19}\b"),
    )

    def __init__(self, path: str | Path):
        self.path = Path(path).expanduser().resolve()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if not self.path.exists():
            self._write({})

    def _read(self) -> dict[str, dict[str, Any]]:
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise MemoryStoreError(f"Could not read local memory: {exc}") from exc
        if not isinstance(data, dict):
            raise MemoryStoreError("Memory file has an invalid format.")
        return data

    def _write(self, data: dict[str, dict[str, Any]]) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with NamedTemporaryFile("w", encoding="utf-8", dir=self.path.parent,
                               prefix=".memory-", suffix=".tmp", delete=False) as handle:
            json.dump(data, handle, indent=2, ensure_ascii=False)
            temporary = Path(handle.name)
        temporary.replace(self.path)

    @classmethod
    def _validate(cls, key: str, value: str) -> tuple[str, str]:
        key, value = key.strip(), value.strip()
        if not key or len(key) > 80:
            raise MemoryStoreError("Memory names must be 1–80 characters.")
        if not value or len(value) > cls.MAX_VALUE_LENGTH:
            raise MemoryStoreError("Memory text must be 1–2000 characters.")
        candidate = key + " " + value
        if any(pattern.search(candidate) for pattern in cls.SECRET_PATTERNS):
            raise MemoryStoreError("This looks like sensitive information. Credentials and payment details cannot be saved.")
        return key, value

    def list_entries(self) -> list[dict[str, str]]:
        data = self._read()
        return [{"key": key, "value": item.get("value", ""),
                 "updated_at": item.get("updated_at", "")}
                for key, item in sorted(data.items())]

    def remember(self, key: str, value: str) -> None:
        key, value = self._validate(key, value)
        data = self._read()
        if key not in data and len(data) >= self.MAX_ENTRIES:
            raise MemoryStoreError("Memory is full. Remove an old entry first.")
        data[key] = {"value": value, "updated_at": datetime.now(timezone.utc).isoformat()}
        self._write(data)

    def forget(self, key: str) -> bool:
        data = self._read()
        existed = key in data
        data.pop(key, None)
        if existed:
            self._write(data)
        return existed
