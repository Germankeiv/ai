"""Allowlisted, read-only tools exposed to the local assistant."""
from __future__ import annotations

import json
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
]


class ReadOnlyWorkspaceAgent:
    """Executes only the two read-only workspace functions advertised to Ollama."""

    def __init__(self, workspace: WorkspaceTools):
        self.workspace = workspace

    @staticmethod
    def definitions() -> list[dict]:
        return TOOL_DEFINITIONS

    def execute(self, name: str, arguments: dict) -> str:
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
            return json.dumps({"error": "This tool is not available."})
        except (WorkspaceError, OSError, UnicodeError) as exc:
            return json.dumps({"error": str(exc)}, ensure_ascii=False)
