"""Checks on an uploaded photo or video. The file's own bytes decide its type, not its name."""
from PIL import Image, UnidentifiedImageError

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_VIDEO_BYTES = 50 * 1024 * 1024

ALLOWED_MESSAGE = "Use a JPEG, PNG or WebP photo, or an MP4, MOV or WebM video."


def sniff_media_type(file):
    """Returns "image" or "video" from the first bytes of the file, or None when it is neither."""
    file.seek(0)
    head = file.read(16)
    file.seek(0)

    if head.startswith(b"\xff\xd8\xff") or head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image"
    # MP4 and MOV both start with a size, then "ftyp"; WebM starts with the EBML marker
    if head[4:8] == b"ftyp" or head.startswith(b"\x1a\x45\xdf\xa3"):
        return "video"
    return None


def read_image_size(file):
    """Opens the photo with Pillow to prove it is a real image. Returns (width, height)."""
    file.seek(0)
    try:
        with Image.open(file) as image:
            image.verify()
        file.seek(0)
        with Image.open(file) as image:
            size = image.size
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        raise ValueError("That file is not a valid photo.")
    finally:
        file.seek(0)
    return size
