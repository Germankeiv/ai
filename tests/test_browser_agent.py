import unittest

from browser_agent import (
    BrowserActionError,
    _ensure_safe_page,
    validate_browser_goal,
    validate_browser_action,
)


class BrowserActionValidationTests(unittest.TestCase):
    def setUp(self):
        self.elements = [
            {
                "id": 0, "tag": "button", "role": "", "label": "Search",
                "text": "Search", "placeholder": "", "href": "",
                "input_type": "", "button_type": "button",
                "visible": True, "enabled": True,
            },
            {
                "id": 1, "tag": "input", "role": "", "label": "Search",
                "text": "", "placeholder": "Search the web", "href": "",
                "input_type": "search", "button_type": "",
                "visible": True, "enabled": True,
            },
            {
                "id": 2, "tag": "input", "role": "", "label": "Password",
                "text": "", "placeholder": "Password", "href": "",
                "input_type": "password", "button_type": "",
                "visible": True, "enabled": True,
            },
            {
                "id": 3, "tag": "button", "role": "", "label": "Buy now",
                "text": "Buy now", "placeholder": "", "href": "",
                "input_type": "", "button_type": "button",
                "visible": True, "enabled": True,
            },
            {
                "id": 4, "tag": "button", "role": "", "label": "Continue",
                "text": "Continue", "placeholder": "", "href": "",
                "input_type": "", "button_type": "submit",
                "visible": True, "enabled": True,
            },
            {
                "id": 5, "tag": "input", "role": "", "label": "Name",
                "text": "", "placeholder": "Your name", "href": "",
                "input_type": "text", "button_type": "",
                "visible": True, "enabled": True,
            },
        ]

    def test_rejects_disallowed_browser_goals(self):
        for goal in ("", "purchase item", "x" * 1001):
            with self.subTest(goal_length=len(goal)), self.assertRaises(BrowserActionError):
                validate_browser_goal(goal)
        self.assertEqual(validate_browser_goal("Search for algebra help"), "Search for algebra help")

    def test_validates_click_on_visible_button(self):
        result = validate_browser_action({
            "action": "click", "element_id": 0,
            "target": "Search", "reason": "The user asked to search.",
        }, self.elements)
        self.assertEqual(result.action, "click")
        self.assertEqual(result.target, "Search")

    def test_validates_text_entry_in_search_field(self):
        result = validate_browser_action({
            "action": "type", "element_id": 1,
            "target": "Search the web", "text": "weather forecast",
            "reason": "The user asked to search for this phrase.",
        }, self.elements)
        self.assertEqual(result.text, "weather forecast")
        self.assertIn("weather forecast", result.preview_text())

    def test_rejects_unknown_actions_and_invalid_ids(self):
        for payload in (
            {"action": "navigate", "element_id": 0, "target": "Search", "reason": "Open page"},
            {"action": "click", "element_id": True, "target": "Search", "reason": "Click target"},
            {"action": "click", "element_id": 99, "target": "Search", "reason": "Click target"},
            [],
        ):
            with self.subTest(payload=payload), self.assertRaises(BrowserActionError):
                validate_browser_action(payload, self.elements)

    def test_rejects_hidden_or_disabled_targets(self):
        for field, value in (("visible", False), ("enabled", False)):
            elements = [dict(self.elements[0], **{field: value})]
            with self.subTest(field=field), self.assertRaises(BrowserActionError):
                validate_browser_action({
                    "action": "click", "element_id": 0,
                    "target": "Search", "reason": "Click search.",
                }, elements)

    def test_blocks_purchase_and_sensitive_controls(self):
        for element_id in (2, 3):
            with self.subTest(element_id=element_id), self.assertRaises(BrowserActionError):
                validate_browser_action({
                    "action": "click", "element_id": element_id,
                    "target": "Target", "reason": "The user asked for it.",
                }, self.elements)

    def test_allows_enter_only_on_search_fields(self):
        result = validate_browser_action({
            "action": "submit_search", "element_id": 1,
            "target": "Search the web", "reason": "The user explicitly asked to run this search.",
        }, self.elements)
        self.assertEqual(result.action, "submit_search")
        with self.assertRaises(BrowserActionError):
            validate_browser_action({
                "action": "submit_search", "element_id": 5,
                "target": "Your name", "reason": "The user asked to continue.",
            }, self.elements)

    def test_blocks_form_submission(self):
        with self.assertRaises(BrowserActionError):
            validate_browser_action({
                "action": "click", "element_id": 4,
                "target": "Continue", "reason": "Continue the form.",
            }, self.elements)

    def test_typing_only_allowed_in_plain_text_fields(self):
        for element_id in (0, 2):
            with self.subTest(element_id=element_id), self.assertRaises(BrowserActionError):
                validate_browser_action({
                    "action": "type", "element_id": element_id,
                    "target": "Field", "text": "hello",
                    "reason": "The user asked to type.",
                }, self.elements)

    def test_blocks_text_fields_marked_as_credentials(self):
        element = dict(self.elements[5], name="account_password", autocomplete="current-password")
        with self.assertRaises(BrowserActionError):
            validate_browser_action({
                "action": "type", "element_id": 0,
                "target": "Your name", "text": "ordinary text",
                "reason": "The user asked to type.",
            }, [element])

    def test_blocks_disallowed_browser_text(self):
        with self.assertRaises(BrowserActionError):
            validate_browser_action({
                "action": "type", "element_id": 5,
                "target": "Your name", "text": "purchase item",
                "reason": "The user asked to enter text.",
            }, self.elements)

    def test_blocks_credential_like_text(self):
        with self.assertRaises(BrowserActionError):
            validate_browser_action({
                "action": "type", "element_id": 5,
                "target": "Your name", "text": "my password is secret",
                "reason": "The user asked to enter text.",
            }, self.elements)

    def test_blocks_checkout_and_payment_pages(self):
        class FakeLocator:
            def __init__(self, text):
                self.text = text
            def inner_text(self, timeout=None):
                return self.text

        class FakePage:
            url = "https://example.test/cart"
            def __init__(self, title, body):
                self._title = title
                self._body = body
            def title(self):
                return self._title
            def locator(self, selector):
                return FakeLocator(self._body)

        with self.assertRaises(BrowserActionError):
            _ensure_safe_page(FakePage("Shopping", "Your order summary and payment details"))
        _ensure_safe_page(FakePage("Documentation", "Welcome to the help page."))

    def test_requires_reason_and_bounded_text(self):
        for reason, text in (("", "hello"), ("Because", "x" * 2001)):
            with self.subTest(reason=reason, text_length=len(text)), self.assertRaises(BrowserActionError):
                validate_browser_action({
                    "action": "type", "element_id": 5,
                    "target": "Your name", "text": text,
                    "reason": reason,
                }, self.elements)


if __name__ == "__main__":
    unittest.main()
