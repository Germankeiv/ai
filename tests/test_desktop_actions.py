import unittest

from desktop_actions import ClickProposal, DesktopProposalError, validate_click_proposal


class ClickProposalTests(unittest.TestCase):
    def setUp(self):
        self.valid = {
            "action": "click",
            "x": 250,
            "y": 120,
            "target": "Open the Settings tab",
            "reason": "The user asked to open settings.",
        }

    def test_validates_one_click_proposal(self):
        proposal = validate_click_proposal(self.valid, screen_width=1280, screen_height=720)
        self.assertEqual(proposal, ClickProposal(250, 120, "Open the Settings tab", "The user asked to open settings."))
        self.assertIn("No click has been performed", proposal.preview_text())

    def test_rejects_non_object_and_non_click_actions(self):
        with self.assertRaises(DesktopProposalError):
            validate_click_proposal([], screen_width=1280, screen_height=720)
        payload = dict(self.valid, action="type")
        with self.assertRaises(DesktopProposalError):
            validate_click_proposal(payload, screen_width=1280, screen_height=720)

    def test_rejects_coordinates_outside_screen(self):
        for x, y in ((-1, 10), (1280, 10), (10, 720)):
            with self.subTest(x=x, y=y), self.assertRaises(DesktopProposalError):
                validate_click_proposal(dict(self.valid, x=x, y=y), screen_width=1280, screen_height=720)

    def test_rejects_boolean_and_fractional_coordinates(self):
        for x in (True, 2.5, "20"):
            with self.subTest(x=x), self.assertRaises(DesktopProposalError):
                validate_click_proposal(dict(self.valid, x=x), screen_width=1280, screen_height=720)

    def test_requires_target_and_reason(self):
        for key in ("target", "reason"):
            payload = dict(self.valid)
            payload[key] = ""
            with self.subTest(key=key), self.assertRaises(DesktopProposalError):
                validate_click_proposal(payload, screen_width=1280, screen_height=720)

    def test_rejects_invalid_screen_dimensions(self):
        for width, height in ((0, 720), (1280, -1), (True, 720)):
            with self.subTest(width=width, height=height), self.assertRaises(DesktopProposalError):
                validate_click_proposal(self.valid, screen_width=width, screen_height=height)


if __name__ == "__main__":
    unittest.main()
