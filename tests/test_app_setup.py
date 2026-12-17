import tempfile
import unittest
from pathlib import Path

from PIL import Image

from app_setup import create_app_icon


class AppIconTests(unittest.TestCase):
    def test_creates_multisize_windows_icon(self):
        with tempfile.TemporaryDirectory() as folder:
            icon_path = create_app_icon(Path(folder) / "german-keiv-ai.ico")
            self.assertTrue(icon_path.is_file())
            with Image.open(icon_path) as icon:
                self.assertEqual(icon.format, "ICO")
                self.assertEqual(icon.size, (256, 256))


if __name__ == "__main__":
    unittest.main()
