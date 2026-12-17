"""Allowlisted workspace tools with explicit approval for new-file creation."""
from __future__ import annotations

import json
from typing import Callable

from workspace_tools import WorkspaceTools, WorkspaceError


TOOL_DEFINITIONS = [
    {
        "type": "function",
        "function": {
            "name": "list_workspace",
            "description": "List files and folders in the assistant's restricted workspace. Use a relative folder path; use '.' for the workspace root.",
            "parameters": {
                "type": "object",
                "properties": {"folder": {"type": "string", "description": "Relative folder path, or '.' for the root."}},
                "required": ["folder"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "read_workspace_file",
            "description": "Read a supported text or source-code file from the assistant's restricted workspace. Only use relative paths.",
            "parameters": {
                "type": "object",
                "properties": {"path": {"type": "string", "description": "Relative path to a text file inside the workspace."}},
                "required": ["path"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "propose_create_workspace_file",
            "description": "Propose creating a brand-new text or source file inside the workspace. This always pauses for explicit user approval. Existing files can never be overwritten.",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "New relative file path inside the workspace."},
                    "content": {"type": "string", "description": "Complete proposed file contents."},
                },
                "required": ["path", "content"],
            },
        },
    },
]


class ReadOnlyWorkspaceAgent:
    """Executes read tools directly; creation is gated by a UI approval callback."""

    def __init__(self, workspace: WorkspaceTools):
        self.workspace = workspace

    @staticmethod
    def definitions() -> list[dict]:
        return TOOL_DEFINITIONS

    def execute(
        self,
        name: str,
        arguments: dict,
        *,
        approval_callback: Callable[[str, str], bool] | None = None,
    ) -> str:
        if not isinstance(arguments, dict):
            return json.dumps({"error": "Tool arguments must be an object."})
        try:
            if name == "list_workspace":
                folder = arguments.get("folder", ".")
                if not isinstance(folder, str):
                    raise WorkspaceError("Folder must be a relative path string.")
                entries = self.workspace.list_files(folder)[:200]
                return json.dumps({"folder": folder, "entries": entries}, ensure_ascii=False)
            if name == "read_workspace_file":
                path = arguments.get("path")
                if not isinstance(path, str) or not path:
                    raise WorkspaceError("A relative file path is required.")
                content = self.workspace.read_text(path)
                return json.dumps({"path": path, "content": content}, ensure_ascii=False)
            if name == "propose_create_workspace_file":
                path = arguments.get("path")
                content = arguments.get("content")
                if not isinstance(path, str) or not path:
                    raise WorkspaceError("A relative file path is required.")
                if not isinstance(content, str):
                    raise WorkspaceError("File content must be text.")
                target = self.workspace._resolve(path)
                if target.exists():
                    raise WorkspaceError("That file already exists; overwriting is never allowed.")
                if not target.parent.is_dir():
                    raise WorkspaceError("The destination folder must already exist.")
                if target.suffix.lower() not in self.workspace.ALLOWED_TEXT_SUFFIXES:
                    raise WorkspaceError("That file type is not allowed.")
                if len(content.encode("utf-8")) > 100_000:
                    raise WorkspaceError("Proposed files are limited to 100 KB.")
                if approval_callback is None or not approval_callback(path, content):
                    return json.dumps({"approved": False, "message": "The user declined or cancelled file creation."})
                created = self.workspace.create_text_file(path, content)
                return json.dumps({"approved": True, "path": str(created.relative_to(self.workspace.root)), "message": "New file created."})
            return json.dumps({"error": "This tool is not available."})
        except (WorkspaceError, OSError, UnicodeError) as exc:
            return json.dumps({"error": str(exc)}, ensure_ascii=False)
