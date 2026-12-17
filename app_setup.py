"""Windows app icon and Start Menu registration for GermanKeiv AI."""
from __future__ import annotations

import os
from pathlib import Path
import subprocess
import sys


def _user_app_data() -> Path:
    base = os.environ.get("LOCALAPPDATA")
    if base:
        return Path(base) / "GermanKeivAI"
    return Path.home() / ".local" / "share" / "GermanKeivAI"


def create_app_icon(path: Path) -> Path:
    """Create a compact GK icon locally; no image download is required."""
    from PIL import Image, ImageDraw, ImageFont

    path.parent.mkdir(parents=True, exist_ok=True)
    size = 256
    image = Image.new("RGBA", (size, size), (9, 15, 29, 255))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((10, 10, 246, 246), radius=54, fill=(18, 31, 52), outline=(218, 174, 91), width=8)
    draw.rounded_rectangle((28, 28, 228, 228), radius=42, outline=(54, 79, 117), width=3)
    try:
        font = ImageFont.truetype("segoeuib.ttf", 104)
    except OSError:
        try:
            font = ImageFont.truetype("arialbd.ttf", 104)
        except OSError:
            font = ImageFont.load_default()
    text = "GK"
    bounds = draw.textbbox((0, 0), text, font=font, stroke_width=0)
    x = (size - (bounds[2] - bounds[0])) / 2 - bounds[0]
    y = (size - (bounds[3] - bounds[1])) / 2 - bounds[1] - 4
    draw.text((x, y), text, font=font, fill=(239, 197, 111), stroke_width=1, stroke_fill=(111, 77, 30))
    image.save(path, format="ICO", sizes=[(256, 256), (128, 128), (64, 64), (32, 32), (16, 16)])
    return path


def create_start_menu_shortcut(project_root: Path, icon_path: Path) -> bool:
    """Register the source-run app in Start Menu. Taskbar pinning stays user-controlled."""
    if sys.platform != "win32":
        return False
    start_menu = Path(os.environ.get("APPDATA", str(Path.home()))) / "Microsoft" / "Windows" / "Start Menu" / "Programs"
    shortcut = start_menu / "GermanKeiv AI.lnk"
    run_script = project_root / "run.bat"
    if not run_script.is_file():
        return False
    script = (
        "$shell = New-Object -ComObject WScript.Shell; "
        "$link = $shell.CreateShortcut($env:GK_SHORTCUT_PATH); "
        "$link.TargetPath = $env:GK_TARGET_PATH; "
        "$link.Arguments = '/c \"' + $env:GK_RUN_SCRIPT + '\"'; "
        "$link.WorkingDirectory = $env:GK_WORKING_DIR; "
        "$link.IconLocation = $env:GK_ICON_PATH + ',0'; "
        "$link.Description = 'Open the GermanKeiv AI desktop assistant'; "
        "$link.Save()"
    )
    env = os.environ.copy()
    env.update({
        "GK_SHORTCUT_PATH": str(shortcut),
        "GK_TARGET_PATH": os.environ.get("COMSPEC", "cmd.exe"),
        "GK_RUN_SCRIPT": str(run_script),
        "GK_WORKING_DIR": str(project_root),
        "GK_ICON_PATH": str(icon_path),
    })
    try:
        start_menu.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
            env=env, check=True, timeout=15, capture_output=True, text=True,
        )
        return shortcut.is_file()
    except (OSError, subprocess.SubprocessError):
        return False


def prepare_app_installation(project_root: Path) -> tuple[Path | None, str]:
    """Prepare icon and Start Menu shortcut; failures never prevent app startup."""
    try:
        icon_path = create_app_icon(_user_app_data() / "german-keiv-ai.ico")
    except Exception:
        icon_path = None
    if sys.platform == "win32" and icon_path:
        if create_start_menu_shortcut(project_root.resolve(), icon_path):
            return icon_path, "Start Menu shortcut ready · Right-click it to pin to taskbar"
        return icon_path, "App ready · Start Menu shortcut could not be created automatically"
    return icon_path, "App ready · Start Menu registration is available on Windows"
