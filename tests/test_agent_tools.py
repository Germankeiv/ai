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
        self.assertEqual(names, {"list_workspace", "read_workspace_file", "propose_create_workspace_file"})


    def test_create_proposal_is_denied_without_approval(self):
        result = json.loads(self.agent.execute(
            "propose_create_workspace_file",
            {"path": "draft.txt", "content": "hello"},
        ))
        self.assertFalse(result["approved"])
        self.assertFalse((Path(self.temp.name) / "draft.txt").exists())

    def test_create_proposal_requires_and_uses_approval(self):
        approvals = []
        def approve(path, content):
            approvals.append((path, content))
            return True

        result = json.loads(self.agent.execute(
            "propose_create_workspace_file",
            {"path": "draft.txt", "content": "hello"},
            approval_callback=approve,
        ))
        self.assertTrue(result["approved"])
        self.assertEqual(approvals, [("draft.txt", "hello")])
        self.assertEqual((Path(self.temp.name) / "draft.txt").read_text(), "hello")

    def test_declined_creation_does_not_write(self):
        result = json.loads(self.agent.execute(
            "propose_create_workspace_file",
            {"path": "draft.txt", "content": "hello"},
            approval_callback=lambda path, content: False,
        ))
        self.assertFalse(result["approved"])
        self.assertFalse((Path(self.temp.name) / "draft.txt").exists())

    def test_creation_cannot_overwrite_existing_file(self):
        self.workspace.create_text_file("draft.txt", "original")
        result = json.loads(self.agent.execute(
            "propose_create_workspace_file",
            {"path": "draft.txt", "content": "replacement"},
            approval_callback=lambda path, content: True,
        ))
        self.assertIn("error", result)
        self.assertEqual((Path(self.temp.name) / "draft.txt").read_text(), "original")

    def test_creation_rejects_missing_parent_folder(self):
        result = json.loads(self.agent.execute(
            "propose_create_workspace_file",
            {"path": "missing/draft.txt", "content": "hello"},
            approval_callback=lambda path, content: True,
        ))
        self.assertIn("error", result)
        self.assertFalse((Path(self.temp.name) / "missing").exists())


if __name__ == "__main__":
    unittest.main()
