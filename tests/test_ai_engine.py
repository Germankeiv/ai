import json
import threading
import unittest
from unittest.mock import patch

from ai_engine import OllamaClient


class FakeResponse:
    status_code = 200
    text = ""

    def __init__(self, packet):
        self.packet = packet
        self.closed = False

    def raise_for_status(self):
        return None

    def iter_lines(self):
        yield json.dumps(self.packet).encode("utf-8")

    def close(self):
        self.closed = True


class OllamaToolCallingTests(unittest.TestCase):
    @patch("ai_engine.requests.post")
    def test_executes_allowlisted_tool_then_returns_final_answer(self, post):
        tool_call = {
            "function": {
                "name": "list_workspace",
                "arguments": {"folder": "."},
            }
        }
        first = FakeResponse({"message": {"tool_calls": [tool_call]}, "done": True})
        second = FakeResponse({"message": {"content": "I found notes.txt."}, "done": True})
        post.side_effect = [first, second]
        execute = unittest.mock.Mock(return_value='{"entries":[{"name":"notes.txt","type":"file"}]}')
        client = OllamaClient("http://127.0.0.1:11434", "qwen2.5:7b")

        answer = client.chat(
            [{"role": "user", "content": "What files are in my workspace?"}],
            threading.Event(),
            tools=[{"type": "function", "function": {"name": "list_workspace"}}],
            tool_executor=execute,
        )

        self.assertEqual(answer, "I found notes.txt.")
        execute.assert_called_once_with("list_workspace", {"folder": "."})
        self.assertEqual(post.call_count, 2)
        second_payload = post.call_args_list[1].kwargs["json"]
        self.assertEqual(second_payload["messages"][-1]["role"], "tool")
        self.assertIn("notes.txt", second_payload["messages"][-1]["content"])
        self.assertTrue(first.closed)
        self.assertTrue(second.closed)

    @patch("ai_engine.requests.post")
    def test_does_not_send_tools_without_executor(self, post):
        response = FakeResponse({"message": {"content": "Hello."}, "done": True})
        post.return_value = response
        client = OllamaClient("http://127.0.0.1:11434", "qwen2.5:7b")

        self.assertEqual(client.chat([{"role": "user", "content": "Hi"}]), "Hello.")
        self.assertNotIn("tools", post.call_args.kwargs["json"])


if __name__ == "__main__":
    unittest.main()
