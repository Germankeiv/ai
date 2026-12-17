"""Validate model-suggested desktop actions without executing them.

This module is deliberately proposal-only: it never moves the mouse or sends
keyboard input. A future UI can display a validated proposal for review.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any


class DesktopProposalError(ValueError):
    """Raised when a proposed desktop action is incomplete or unsafe."""


@dataclass(frozen=True)
class ClickProposal:
    x: int
    y: int
    target: str
    reason: str

    def preview_text(self) -> str:
        return (
            f"Proposed action: click once\n"
            f"Target: {self.target}\n"
            f"Screen position: ({self.x}, {self.y})\n"
            f"Reason: {self.reason}\n\n"
            "This is only a proposal. No click has been performed."
        )


def validate_click_proposal(
    payload: Any, *, screen_width: int, screen_height: int
) -> ClickProposal:
    """Validate one click suggestion against the current screen dimensions."""
    if not isinstance(payload, dict):
        raise DesktopProposalError("The action proposal must be an object.")
    if not isinstance(screen_width, int) or isinstance(screen_width, bool) or screen_width <= 0:
        raise DesktopProposalError("Screen width must be a positive integer.")
    if not isinstance(screen_height, int) or isinstance(screen_height, bool) or screen_height <= 0:
        raise DesktopProposalError("Screen height must be a positive integer.")
    if payload.get("action") != "click":
        raise DesktopProposalError("Only a single click proposal is supported.")
    x, y = payload.get("x"), payload.get("y")
    if any(not isinstance(v, int) or isinstance(v, bool) for v in (x, y)):
        raise DesktopProposalError("Click coordinates must be whole numbers.")
    if not (0 <= x < screen_width and 0 <= y < screen_height):
        raise DesktopProposalError("The proposed click is outside the current screen.")
    target, reason = payload.get("target"), payload.get("reason")
    if not isinstance(target, str) or not 2 <= len(target.strip()) <= 160:
        raise DesktopProposalError("A clear target description (2–160 characters) is required.")
    if not isinstance(reason, str) or not 4 <= len(reason.strip()) <= 400:
        raise DesktopProposalError("A short explanation (4–400 characters) is required.")
    return ClickProposal(x=x, y=y, target=target.strip(), reason=reason.strip())
