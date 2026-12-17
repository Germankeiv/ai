import tempfile
import unittest
from pathlib import Path

from memory_store import MemoryStore, MemoryStoreError
from workspace_tools import WorkspaceTools, WorkspaceError


class MemoryStoreTests(unittest.TestCase):
    def test_remember_update_and_forget(self):
        with tempfile.TemporaryDirectory() as folder:
            store = MemoryStore(Path(folder) / "memory.json")
            store.remember("theme", "dark blue")
            store.remember("theme", "dark navy")
            self.assertEqual(store.list_entries()[0]["value"], "dark navy")
            self.assertTrue(store.forget("theme"))
            self.assertFalse(store.forget("theme"))

    def test_rejects_credentials(self):
        with tempfile.TemporaryDirectory() as folder:
            store = MemoryStore(Path(folder) / "memory.json")
            with self.assertRaises(MemoryStoreError):
                store.remember("account", "my password is example")


class WorkspaceTests(unittest.TestCase):
    def test_create_read_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as folder:
            tools = WorkspaceTools(folder)
            tools.create_text_file("notes/hello.txt", "hello")
            self.assertEqual(tools.read_text("notes/hello.txt"), "hello")
            with self.assertRaises(WorkspaceError):
                tools.create_text_file("notes/hello.txt", "replace")

    def test_rejects_path_escape(self):
        with tempfile.TemporaryDirectory() as folder:
            tools = WorkspaceTools(folder)
            with self.assertRaises(WorkspaceError):
                tools.read_text("../outside.txt")


if __name__ == "__main__":
    unittest.main()
