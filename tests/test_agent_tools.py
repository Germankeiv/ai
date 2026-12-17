import json
import tempfile
import unittest
from pathlib import Path

from agent_tools import ReadOnlyWorkspaceAgent
from workspace_tools import WorkspaceTools


class ReadOnlyAgentToolTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.workspace = WorkspaceTools(self.temp.name)
        self.agent = ReadOnlyWorkspaceAgent(self.workspace)

    def tearDown(self):
        self.temp.cleanup()

    def test_lists_workspace_entries(self):
        self.workspace.create_text_file("notes.txt", "hello")
        result = json.loads(self.agent.execute("list_workspace", {"folder": "."}))
        self.assertEqual(result["entries"][0], {"name": "notes.txt", "type": "file"})

    def test_reads_workspace_text_file(self):
        self.workspace.create_text_file("notes.txt", "workspace contents")
        result = json.loads(self.agent.execute("read_workspace_file", {"path": "notes.txt"}))
        self.assertEqual(result["content"], "workspace contents")

    def test_rejects_path_escape(self):
        result = json.loads(self.agent.execute("read_workspace_file", {"path": "../outside.txt"}))
        self.assertIn("error", result)

    def test_unknown_tool_cannot_write(self):
        result = json.loads(self.agent.execute("create_file", {"path": "new.txt", "content": "x"}))
        self.assertIn("error", result)
        self.assertFalse((Path(self.temp.name) / "new.txt").exists())

    def test_tool_definitions_are_read_only(self):
        names = {item["function"]["name"] for item in self.agent.definitions()}
        self.assertEqual(names, {"list_workspace", "read_workspace_file"})


if __name__ == "__main__":
    unittest.main()
