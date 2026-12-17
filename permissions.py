"""Permission rules for future computer and file tools."""
from dataclasses import dataclass
from enum import Enum
from pathlib import Path


class Action(str, Enum):
    READ_SCREEN = "read_screen"
    READ_FILE = "read_file"
    WRITE_WORKSPACE = "write_workspace"
    CONTROL_MOUSE_KEYBOARD = "control_mouse_keyboard"
    OPEN_WEBSITE = "open_website"
    SEND_MESSAGE = "send_message"
    PUBLISH = "publish"
    INSTALL_SOFTWARE = "install_software"
    CHANGE_SYSTEM_SETTINGS = "change_system_settings"
    DELETE_OR_OVERWRITE = "delete_or_overwrite"
    PURCHASE = "purchase"
    PAYMENT = "payment"
    MONEY_TRANSFER = "money_transfer"


@dataclass(frozen=True)
class Decision:
    allowed: bool
    requires_approval: bool
    reason: str


class PermissionPolicy:
    HARD_BLOCKED = {Action.PURCHASE, Action.PAYMENT, Action.MONEY_TRANSFER}
    APPROVAL_REQUIRED = {
        Action.CONTROL_MOUSE_KEYBOARD, Action.OPEN_WEBSITE, Action.SEND_MESSAGE,
        Action.PUBLISH, Action.INSTALL_SOFTWARE, Action.CHANGE_SYSTEM_SETTINGS,
        Action.DELETE_OR_OVERWRITE,
    }

    def __init__(self, workspace: str | Path):
        self.workspace = Path(workspace).expanduser().resolve()

    def check(self, action: Action, *, approved: bool = False) -> Decision:
        if action in self.HARD_BLOCKED:
            return Decision(False, False, "Purchases, payments, and money transfers are disabled.")
        if action in self.APPROVAL_REQUIRED and not approved:
            return Decision(False, True, "This action needs your explicit approval first.")
        return Decision(True, False, "Allowed by the current permission policy.")

    def resolve_workspace_path(self, user_path: str | Path) -> Path:
        candidate = (self.workspace / user_path).resolve()
        try:
            candidate.relative_to(self.workspace)
        except ValueError as exc:
            raise PermissionError("That path is outside the AI workspace.") from exc
        return candidate
