"""One-shot screenshot capture. Images remain in memory and are never saved."""
from __future__ import annotations
import base64
from io import BytesIO
from PIL import Image

class ScreenCaptureError(RuntimeError):
    pass

def image_to_jpeg_base64(image: Image.Image, max_dimension: int = 1600, quality: int = 82) -> str:
    if max_dimension < 320 or not 30 <= quality <= 95:
        raise ValueError("Invalid screenshot encoding settings.")
    frame = image.convert("RGB")
    frame.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)
    buffer = BytesIO()
    frame.save(buffer, format="JPEG", quality=quality, optimize=True)
    return base64.b64encode(buffer.getvalue()).decode("ascii")

def capture_screen_base64(max_dimension: int = 1600, quality: int = 82) -> str:
    """Capture the current virtual desktop once and return an in-memory JPEG."""
    try:
        import mss
        with mss.mss() as capture:
            if not capture.monitors:
                raise ScreenCaptureError("No display was detected.")
            shot = capture.grab(capture.monitors[0])
            image = Image.frombytes("RGB", shot.size, shot.rgb)
            return image_to_jpeg_base64(image, max_dimension, quality)
    except ScreenCaptureError:
        raise
    except Exception as exc:
        raise ScreenCaptureError(f"Could not capture the screen: {exc}") from exc
