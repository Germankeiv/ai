"""Restricted text-file tools for the assistant's dedicated workspace."""
from __future__ import annotations

from pathlib import Path


class WorkspaceError(ValueError):
    pass


class WorkspaceTools:
    MAX_READ_BYTES = 1_000_000
    MAX_WRITE_BYTES = 1_000_000
    ALLOWED_TEXT_SUFFIXES = {".txt", ".md", ".py", ".js", ".html", ".css", ".json", ".csv", ".xml", ".yml", ".yaml", ".ini", ".log"}

    def __init__(self, root: str | Path):
        self.root = Path(root).expanduser().resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _resolve(self, relative_path: str | Path) -> Path:
        raw = Path(relative_path)
        if raw.is_absolute():
            raise WorkspaceError("Use a path relative to the AI workspace.")
        target = (self.root / raw).resolve()
        try:
            target.relative_to(self.root)
        except ValueError as exc:
            raise WorkspaceError("That path is outside the AI workspace.") from exc
        return target

    def list_files(self, relative_dir: str = ".") -> list[dict[str, str]]:
        folder = self._resolve(relative_dir)
        if not folder.exists() or not folder.is_dir():
            raise WorkspaceError("That workspace folder does not exist.")
        results = []
        for item in sorted(folder.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower())):
            results.append({"name": item.name, "type": "folder" if item.is_dir() else "file"})
        return results

    def read_text(self, relative_path: str) -> str:
        target = self._resolve(relative_path)
        if target.suffix.lower() not in self.ALLOWED_TEXT_SUFFIXES:
            raise WorkspaceError("Only common text and source-code files can be read.")
        if not target.is_file():
            raise WorkspaceError("That file does not exist.")
        if target.stat().st_size > self.MAX_READ_BYTES:
            raise WorkspaceError("That file is too large for the safe text reader.")
        return target.read_text(encoding="utf-8")

    def create_folder(self, relative_path: str) -> Path:
        target = self._resolve(relative_path)
        if target.exists():
            raise WorkspaceError("That path already exists; nothing was changed.")
        target.mkdir(parents=True)
        return target

    def create_text_file(self, relative_path: str, content: str) -> Path:
        target = self._resolve(relative_path)
        if target.suffix.lower() not in self.ALLOWED_TEXT_SUFFIXES:
            raise WorkspaceError("That file type is not allowed in the workspace writer.")
        if target.exists():
            raise WorkspaceError("The file already exists. Overwriting is not supported by this safe writer.")
        encoded = content.encode("utf-8")
        if len(encoded) > self.MAX_WRITE_BYTES:
            raise WorkspaceError("The new file is too large.")
        target.parent.mkdir(parents=True, exist_ok=True)
        # Exclusive creation prevents accidentally replacing an existing file.
        with target.open("x", encoding="utf-8", newline="") as handle:
            handle.write(content)
        return target
