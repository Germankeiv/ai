import base64
import unittest
from io import BytesIO

from PIL import Image

from screen_vision import image_to_jpeg_base64


class ScreenVisionTests(unittest.TestCase):
    def test_encodes_resized_jpeg_in_memory(self):
        image = Image.new("RGB", (2400, 1200), "navy")
        encoded = image_to_jpeg_base64(image, max_dimension=1200)
        decoded = Image.open(BytesIO(base64.b64decode(encoded)))
        self.assertEqual(decoded.format, "JPEG")
        self.assertEqual(decoded.size, (1200, 600))

    def test_rejects_invalid_settings(self):
        with self.assertRaises(ValueError):
            image_to_jpeg_base64(Image.new("RGB", (100, 100)), max_dimension=100)


if __name__ == "__main__":
    unittest.main()
