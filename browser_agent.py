"""Approval-gated browser actions using a visible Microsoft Edge session.

Only visible links/buttons and ordinary text/search fields are exposed. The model
can propose one action; the UI must obtain approval before execute_browser_action.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import json
import shutil
import subprocess
import time
from typing import Any
from urllib.request import urlopen


ELEMENT_SELECTOR = "a,button,input,textarea,[role='button'],[role='link']"
BLOCKED_TERMS = (
    "purchase", "buy now", "checkout", "payment", "pay now", "billing",
    "credit card", "debit card", "cvv", "security code", "password",
    "passcode", "verification code", "one-time code", "two-factor",
    "delete", "remove account", "close account", "unsubscribe",
    "change password", "reset password", "sign in", "log in", "logout",
    "log out", "transfer money", "bank account", "account settings",
    "security settings", "change email", "change username", "profile settings",
    "firearm", "gun", "weapon", "ammunition", "knife", "knives", "pepper spray",
    "cannabis", "marijuana", "thc", "cbd", "recreational drug", "vape", "nicotine",
    "alcohol", "casino", "sports betting", "gambling", "online betting",
    "prediction market", "lottery", "pornography", "adult content",
    "dangerous challenge", "stunt challenge", "choking challenge", "blackout challenge",
)
SENSITIVE_INPUT_TYPES = {"password", "email", "tel", "number", "hidden"}
SENSITIVE_TEXT_MARKERS = (
    "password", "passcode", "verification code", "one-time code",
    "security code", "credit card", "debit card", "cvv", "bank account",
    "social security", "ssn", "api key", "access token", "email", "username",
)


class BrowserActionError(RuntimeError):
    pass


@dataclass(frozen=True)
class BrowserActionProposal:
    action: str
    element_id: int
    target: str
    reason: str
    text: str = ""
    tag: str = ""
    role: str = ""
    placeholder: str = ""
    name: str = ""
    autocomplete: str = ""
    input_type: str = ""
    button_type: str = ""
    href: str = ""

    def preview_text(self) -> str:
        if self.action == "type":
            detail = f'Type this exact text: "{self.text}"'
        elif self.action == "submit_search":
            detail = "Press Enter in this search field"
        else:
            detail = "Click once"
        return (
            f"Browser action: {detail}\nTarget: {self.target}\n"
            f"Reason: {self.reason}\n\n"
            "Nothing happens until you approve this action."
        )

    def to_payload(self) -> dict:
        result = {
            "action": self.action,
            "element_id": self.element_id,
            "target": self.target,
            "reason": self.reason,
        }
        if self.action == "type":
            result["text"] = self.text
        return result


def _blocked(value: str) -> bool:
    lowered = value.casefold()
    return any(term in lowered for term in BLOCKED_TERMS)


def _sensitive_text(value: str) -> bool:
    lowered = value.casefold()
    return any(term in lowered for term in SENSITIVE_TEXT_MARKERS)


def validate_browser_goal(goal: str) -> str:
    if not isinstance(goal, str) or not goal.strip():
        raise BrowserActionError("Enter a clear browser task.")
    if _blocked(goal) or _sensitive_text(goal):
        raise BrowserActionError("This browser task is not available under the current safety restrictions.")
    if len(goal.strip()) > 1000:
        raise BrowserActionError("Browser task descriptions are limited to 1,000 characters.")
    return goal.strip()


def validate_browser_action(payload: Any, elements: list[dict]) -> BrowserActionProposal:
    if not isinstance(payload, dict):
        raise BrowserActionError("The browser action must be a JSON object.")
    action = payload.get("action")
    if action not in {"click", "type", "submit_search"}:
        raise BrowserActionError("Only one click, text-entry, or search-submit action is supported.")
    element_id = payload.get("element_id")
    if not isinstance(element_id, int) or isinstance(element_id, bool):
        raise BrowserActionError("The browser target must use a valid element number.")
    if not 0 <= element_id < len(elements):
        raise BrowserActionError("The selected browser element is no longer available.")
    element = elements[element_id]
    if not isinstance(element, dict) or not element.get("visible") or not element.get("enabled"):
        raise BrowserActionError("The selected browser element is not visible and enabled.")

    tag = str(element.get("tag", "")).lower()
    role = str(element.get("role", "")).lower()
    label = str(element.get("label", "")).strip()
    text_label = str(element.get("text", "")).strip()
    placeholder = str(element.get("placeholder", "")).strip()
    field_name = str(element.get("name", "")).strip()
    autocomplete = str(element.get("autocomplete", "")).strip().lower()
    href = str(element.get("href", "")).strip()
    input_type = str(element.get("input_type", "")).lower()
    button_type = str(element.get("button_type", "")).lower()
    target = label or text_label or placeholder or f"{tag} element {element_id}"
    safety_context = " ".join((label, text_label, placeholder, field_name, autocomplete, href))
    if _blocked(safety_context):
        raise BrowserActionError("This browser target appears sensitive or destructive and is blocked.")

    reason = payload.get("reason")
    if not isinstance(reason, str) or not 4 <= len(reason.strip()) <= 300:
        raise BrowserActionError("A clear reason for the action is required.")
    supplied_target = payload.get("target")
    if not isinstance(supplied_target, str) or not 2 <= len(supplied_target.strip()) <= 160:
        raise BrowserActionError("A short target description is required.")

    if action == "click":
        clickable = tag in {"a", "button"} or role in {"button", "link"}
        if not clickable:
            raise BrowserActionError("The target is not a supported link or button.")
        if button_type == "submit" or input_type == "submit":
            raise BrowserActionError("Form submission is not enabled in this version.")
        if tag == "a" and href and not href.startswith(("http://", "https://", "#", "/")):
            raise BrowserActionError("This type of link destination is not allowed.")
        text_value = ""
    elif action == "type":
        editable = (
            tag == "textarea"
            or (tag == "input" and input_type in {"text", "search"})
        )
        if not editable:
            raise BrowserActionError("Typing is limited to ordinary text and search fields.")
        if (
            input_type in SENSITIVE_INPUT_TYPES
            or autocomplete in {"username", "current-password", "new-password", "one-time-code", "cc-number", "cc-csc"}
            or _sensitive_text(safety_context)
        ):
            raise BrowserActionError("This field may contain private information and is blocked.")
        text_value = payload.get("text")
        if not isinstance(text_value, str) or not 1 <= len(text_value) <= 2000:
            raise BrowserActionError("Text must contain 1–2,000 characters.")
        if _sensitive_text(text_value) or _blocked(text_value):
            raise BrowserActionError("The requested text appears sensitive, restricted, or unsafe for browser automation and is blocked.")
    else:
        if tag != "input" or not (input_type == "search" or role == "searchbox"):
            raise BrowserActionError("Enter is only allowed on a visible search field.")
        if input_type in SENSITIVE_INPUT_TYPES or _sensitive_text(safety_context):
            raise BrowserActionError("This search field appears sensitive and is blocked.")
        text_value = ""

    return BrowserActionProposal(
        action=action,
        element_id=element_id,
        target=target,
        reason=reason.strip(),
        text=text_value,
        tag=tag,
        role=role,
        placeholder=placeholder,
        name=field_name,
        autocomplete=autocomplete,
        input_type=input_type,
        button_type=button_type,
        href=href,
    )


def _edge_executable() -> Path:
    candidates = [
        Path(shutil.which("msedge") or ""),
        Path(shutil.which("MicrosoftEdge") or ""),
        Path("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"),
        Path("C:/Program Files/Microsoft/Edge/Application/msedge.exe"),
        Path.home() / "AppData/Local/Microsoft/Edge/Application/msedge.exe",
    ]
    for candidate in candidates:
        if str(candidate) and candidate.is_file():
            return candidate
    raise BrowserActionError("Microsoft Edge was not found. Install Edge or add msedge.exe to PATH.")


def launch_controlled_edge(profile_dir: str | Path, port: int = 9222) -> bool:
    """Launch a separate visible Edge profile with localhost-only CDP.

    Returns False if this assistant's debugging endpoint is already available.
    """
    profile = Path(profile_dir).expanduser().resolve()
    profile.mkdir(parents=True, exist_ok=True)
    active_port_file = profile / "DevToolsActivePort"
    try:
        with urlopen(f"http://127.0.0.1:{port}/json/version", timeout=0.5):
            endpoint_is_running = True
    except Exception:
        endpoint_is_running = False
    if endpoint_is_running:
        try:
            recorded_port = active_port_file.read_text(encoding="utf-8").splitlines()[0].strip()
        except (OSError, IndexError):
            recorded_port = ""
        if recorded_port == str(port):
            return False
        raise BrowserActionError(
            f"Port {port} is already used by another browser session. Close it or change browser_debugging_port in config.json."
        )
    executable = _edge_executable()
    subprocess.Popen(
        [
            str(executable),
            f"--remote-debugging-port={port}",
            "--remote-debugging-address=127.0.0.1",
            f"--user-data-dir={profile}",
            "--no-first-run",
            "--no-default-browser-check",
            "about:blank",
        ],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        close_fds=True,
    )
    for _ in range(30):
        try:
            with urlopen(f"http://127.0.0.1:{port}/json/version", timeout=0.5):
                return True
        except Exception:
            time.sleep(0.25)
    raise BrowserActionError("Edge did not start its local control endpoint. Close the new Edge window and try again.")


def _controlled_edge_port(profile: Path) -> int | None:
    active_file = profile / "DevToolsActivePort"
    try:
        lines = active_file.read_text(encoding="utf-8").splitlines()
        recorded_port = int(lines[0].strip())
        recorded_path = lines[1].strip()
        if not 1 <= recorded_port <= 65535 or not recorded_path.startswith("/devtools/browser/"):
            return None
        with urlopen(f"http://127.0.0.1:{recorded_port}/json/version", timeout=0.5) as response:
            version = json.loads(response.read().decode("utf-8"))
        websocket_url = str(version.get("webSocketDebuggerUrl", ""))
        if websocket_url.endswith(recorded_path):
            return recorded_port
    except (OSError, ValueError, IndexError, KeyError, TypeError):
        return None
    return None


def launch_controlled_edge(profile_dir: str | Path, port: int = 0) -> int:
    """Launch or reconnect to a separate visible Edge profile on a loopback port.

    Port zero asks Edge to choose an available ephemeral port and write it to
    DevToolsActivePort in this dedicated profile directory.
    """
    if port != 0:
        raise BrowserActionError("The controlled Edge session uses an automatically selected local port. Set browser_debugging_port to 0.")
    profile = Path(profile_dir).expanduser().resolve()
    profile.mkdir(parents=True, exist_ok=True)
    active_port_file = profile / "DevToolsActivePort"
    existing_port = _controlled_edge_port(profile)
    if existing_port is not None:
        return existing_port
    if active_port_file.exists():
        try:
            active_port_file.unlink()
        except OSError:
            raise BrowserActionError("The old Edge session could not be checked. Close its controlled Edge window and try again.")

    executable = _edge_executable()
    subprocess.Popen(
        [
            str(executable),
            "--remote-debugging-port=0",
            "--remote-debugging-address=127.0.0.1",
            f"--user-data-dir={profile}",
            "--no-first-run",
            "--no-default-browser-check",
            "about:blank",
        ],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        close_fds=True,
    )
    for _ in range(60):
        try:
            chosen_port = _controlled_edge_port(profile)
            if chosen_port is not None:
                return chosen_port
        except (OSError, ValueError, IndexError):
            pass
        time.sleep(0.25)
    raise BrowserActionError("Edge did not start its local control endpoint. Close the new Edge window and try again.")


def _browser_page(port: int):
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        raise BrowserActionError("Browser support is not installed. Run run.bat to install the requirements.") from exc

    playwright = sync_playwright().start()
    try:
        browser = playwright.chromium.connect_over_cdp(f"http://127.0.0.1:{port}")
        contexts = browser.contexts
        if not contexts:
            raise BrowserActionError("The controlled Edge browser has no open context.")
        pages = contexts[0].pages
        if not pages:
            page = contexts[0].new_page()
        else:
            visible_pages = []
            for candidate in pages:
                try:
                    if candidate.evaluate("document.visibilityState") == "visible":
                        visible_pages.append(candidate)
                except Exception:
                    continue
            page = visible_pages[-1] if visible_pages else pages[-1]
        yield_page = page
        return playwright, browser, yield_page
    except Exception:
        playwright.stop()
        raise


def _ensure_safe_page(page) -> None:
    """Refuse browser automation on purchase, checkout, or sensitive account pages."""
    try:
        page_text = page.locator("body").inner_text(timeout=2000)[:12000]
    except Exception:
        page_text = ""
    context = " ".join((page.url, page.title(), page_text)).casefold()
    page_terms = (
        "checkout", "shopping cart", "cart total", "order summary",
        "payment details", "payment method", "billing address",
        "place order", "confirm purchase", "review your order",
        "account settings", "security settings", "profile settings",
        "firearm", "gun", "weapon", "ammunition", "knife", "knives",
        "cannabis", "marijuana", "thc", "cbd", "recreational drug", "vape", "nicotine",
        "alcohol", "casino", "sports betting", "gambling", "online betting",
        "prediction market", "lottery", "pornography", "adult content",
        "dangerous challenge", "stunt challenge", "choking challenge", "blackout challenge",
    )
    if any(term in context for term in page_terms):
        raise BrowserActionError(
            "Browser actions are disabled on checkout, payment, order, or sensitive account pages."
        )


def _visible_elements(page) -> list[dict]:
    return page.locator(ELEMENT_SELECTOR).evaluate_all(
        """nodes => nodes.map((el, index) => {
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          const visible = !!(rect.width && rect.height) &&
            style.display !== 'none' && style.visibility !== 'hidden' &&
            Number(style.opacity || 1) > 0;
          const tag = el.tagName.toLowerCase();
          const type = (el.getAttribute('type') || (tag === 'input' ? 'text' : '')).toLowerCase();
          const role = (el.getAttribute('role') || '').toLowerCase();
          const text = (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 140);
          const associatedLabel = el.labels ? Array.from(el.labels).map(item => item.innerText || item.textContent || '').join(' ') : (el.closest('label')?.innerText || '');
          const label = (el.getAttribute('aria-label') || el.getAttribute('title') || associatedLabel || '').trim().replace(/\\s+/g, ' ').slice(0, 140);
          const placeholder = (el.getAttribute('placeholder') || '').trim().slice(0, 120);
          const name = (el.getAttribute('name') || '').trim().slice(0, 100);
          const autocomplete = (el.getAttribute('autocomplete') || '').trim().slice(0, 80);
          const href = tag === 'a' ? (el.href || '') : '';
          const buttonType = tag === 'button' ? (el.getAttribute('type') || 'submit').toLowerCase() : '';
          return {
            id: index, tag, role, label, text, placeholder, name, autocomplete, href,
            input_type: tag === 'input' ? type : '',
            button_type: buttonType,
            visible,
            enabled: !el.disabled && el.getAttribute('aria-disabled') !== 'true'
          };
        })"""
    )


def inspect_current_page(port: int = 9222) -> dict:
    playwright, _browser, page = _browser_page(port)
    try:
        _ensure_safe_page(page)
        elements = _visible_elements(page)
        return {
            "url": page.url[:500],
            "title": page.title()[:200],
            "elements": elements[:120],
        }
    finally:
        playwright.stop()


def execute_browser_action(proposal: BrowserActionProposal, port: int = 9222) -> str:
    playwright, _browser, page = _browser_page(port)
    try:
        _ensure_safe_page(page)
        elements = _visible_elements(page)
        current = validate_browser_action(proposal.to_payload(), elements)
        if (
            current.tag != proposal.tag
            or current.role != proposal.role
            or current.placeholder != proposal.placeholder
            or current.name != proposal.name
            or current.autocomplete != proposal.autocomplete
            or current.input_type != proposal.input_type
            or current.button_type != proposal.button_type
            or current.href != proposal.href
            or current.target != proposal.target
        ):
            raise BrowserActionError("The page changed after approval was requested. Please inspect it and request a fresh action.")
        locator = page.locator(ELEMENT_SELECTOR).nth(proposal.element_id)
        if proposal.action == "click":
            locator.click(timeout=5000)
            return f"Clicked: {proposal.target}"
        if proposal.action == "type":
            locator.fill(proposal.text, timeout=5000)
            return f"Entered the approved text in: {proposal.target}"
        locator.press("Enter", timeout=5000)
        return f"Submitted the search in: {proposal.target}"
    except BrowserActionError:
        raise
    except Exception as exc:
        raise BrowserActionError(f"The browser action could not be completed: {exc}") from exc
    finally:
        playwright.stop()
