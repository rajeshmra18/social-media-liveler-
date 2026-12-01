"""
Prepares uploaded photos and videos before they are saved.

Photos are turned the right way up, made no larger than they need to be, and saved as JPEG, together
with a small preview picture. Videos are cut to the part the person chose, optionally cropped and
muted, saved as MP4 that starts playing before it has fully downloaded, and given a cover picture.
The result is much smaller than what the phone uploaded, so feeds load and start playing faster.

Video work needs FFmpeg (the programs ffmpeg and ffprobe). See FFMPEG_BINARY in settings.
"""
import json
import logging
import os
import subprocess
import tempfile
from dataclasses import dataclass
from io import BytesIO

from django.conf import settings
from django.core.files.base import ContentFile
from PIL import Image, ImageOps

logger = logging.getLogger(__name__)

# Longest side of a saved photo, in pixels
MAX_PHOTO_SIDE = 1440
# Longest side of the small preview picture, in pixels
THUMBNAIL_SIDE = 400
# A saved video is never wider than this
MAX_VIDEO_WIDTH = 1080
MAX_VIDEO_SECONDS = 90
MIN_VIDEO_SECONDS = 0.5
# Seconds before video processing gives up
FFMPEG_TIMEOUT = 180

# Shapes a video can be cropped to (width divided by height). "original" keeps the shape.
ASPECT_RATIOS = {"square": 1.0, "portrait": 4 / 5, "tall": 9 / 16, "landscape": 16 / 9}
ASPECT_CHOICES = ["original", *ASPECT_RATIOS]


class MediaError(ValueError):
    """The file cannot be used. The message is safe to show to the person."""


def video_tools_available():
    return bool(settings.FFMPEG_BINARY and settings.FFPROBE_BINARY)


# ---------------------------------------------------------------------------
# Photos
# ---------------------------------------------------------------------------


def _jpeg_bytes(image, quality):
    buffer = BytesIO()
    image.save(buffer, "JPEG", quality=quality, optimize=True, progressive=True)
    return buffer.getvalue()


def make_thumbnail(image):
    """A small copy of the picture (same shape) as a JPEG file."""
    small = image.copy()
    small.thumbnail((THUMBNAIL_SIDE, THUMBNAIL_SIDE), Image.Resampling.LANCZOS)
    return ContentFile(_jpeg_bytes(small, 75), name="thumbnail.jpg")


def optimize_photo(file):
    """Returns (photo, thumbnail, (width, height)); the first two are JPEG files ready to save."""
    file.seek(0)
    with Image.open(file) as source:
        # Phones store the turn of a photo in a note instead of turning the pixels
        image = ImageOps.exif_transpose(source)
        if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
            # JPEG has no see-through parts; they become white
            image = image.convert("RGBA")
            background = Image.new("RGB", image.size, "white")
            background.paste(image, mask=image.getchannel("A"))
            image = background
        else:
            image = image.convert("RGB")
        image.thumbnail((MAX_PHOTO_SIDE, MAX_PHOTO_SIDE), Image.Resampling.LANCZOS)
        return ContentFile(_jpeg_bytes(image, 85), name="photo.jpg"), make_thumbnail(image), image.size


# ---------------------------------------------------------------------------
# Videos
# ---------------------------------------------------------------------------


def _run(command):
    try:
        done = subprocess.run(command, capture_output=True, timeout=FFMPEG_TIMEOUT, check=False)
    except subprocess.TimeoutExpired:
        raise MediaError("Processing the video took too long. Try a shorter or smaller video.")
    except OSError:
        logger.exception("Could not start %s", command[0])
        raise MediaError("The video could not be processed right now.")
    if done.returncode != 0:
        logger.warning("%s failed: %s", command[0], done.stderr.decode(errors="replace")[-500:])
        raise MediaError("That video could not be read.")
    return done.stdout


def probe_video(path):
    """Returns {"duration", "width", "height", "has_audio"} for a video file, as it looks on screen."""
    output = _run(
        [settings.FFPROBE_BINARY, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", path]
    )
    try:
        data = json.loads(output)
        video = next(stream for stream in data["streams"] if stream.get("codec_type") == "video")
        duration = float(data["format"]["duration"])
        width, height = int(video["width"]), int(video["height"])
    except (ValueError, KeyError, StopIteration, TypeError):
        raise MediaError("That video could not be read.")

    # A phone held upright records sideways and notes the turn; the picture on screen is turned
    rotation = video.get("tags", {}).get("rotate")
    for side_data in video.get("side_data_list", []):
        rotation = side_data.get("rotation", rotation)
    if rotation is not None and abs(int(float(rotation))) % 180 == 90:
        width, height = height, width

    has_audio = any(stream.get("codec_type") == "audio" for stream in data["streams"])
    return {"duration": duration, "width": width, "height": height, "has_audio": has_audio}


@dataclass
class ProcessedVideo:
    video: ContentFile
    poster: ContentFile
    thumbnail: ContentFile
    width: int
    height: int
    duration: float


def process_video(source_path, *, trim_start=None, trim_end=None, muted=False, cover_time=None, aspect="original"):
    """
    Cuts the video to trim_start..trim_end (seconds), crops it to the aspect, drops its sound when
    muted, and returns it with a cover picture. cover_time is a time in the ORIGINAL video.
    """
    info = probe_video(source_path)
    start = max(0.0, trim_start or 0.0)
    end = min(trim_end if trim_end is not None else info["duration"], info["duration"])
    if start >= info["duration"] or end - start < MIN_VIDEO_SECONDS:
        raise MediaError("The video must be at least half a second long.")
    if end - start > MAX_VIDEO_SECONDS + 0.01:
        raise MediaError(f"Videos can be up to {MAX_VIDEO_SECONDS} seconds long. Trim yours shorter.")

    filters = []
    ratio = ASPECT_RATIOS.get(aspect)
    if ratio:
        # Crop from the middle to the chosen shape
        filters.append(f"crop='if(gt(iw/ih,{ratio}),ih*{ratio},iw)':'if(gt(iw/ih,{ratio}),ih,iw/{ratio})'")
    # Not wider than MAX_VIDEO_WIDTH, and an even size, which the video format needs
    filters.append(f"scale='trunc(min({MAX_VIDEO_WIDTH},iw)/2)*2':-2,setsar=1")

    with tempfile.TemporaryDirectory() as folder:
        video_path = os.path.join(folder, "video.mp4")
        audio = ["-an"] if muted or not info["has_audio"] else ["-c:a", "aac", "-b:a", "128k"]
        _run(
            [
                settings.FFMPEG_BINARY, "-y", "-v", "error",
                "-ss", f"{start:.3f}", "-i", source_path, "-t", f"{end - start:.3f}",
                "-vf", ",".join(filters),
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-pix_fmt", "yuv420p",
                # The index goes at the start of the file, so playing can begin before it is all downloaded
                "-movflags", "+faststart",
                *audio,
                video_path,
            ]
        )
        result = probe_video(video_path)

        poster_path = os.path.join(folder, "poster.jpg")
        offset = (cover_time - start) if cover_time is not None else 0.0
        offset = min(max(offset, 0.0), max(result["duration"] - 0.1, 0.0))
        _run(
            [
                settings.FFMPEG_BINARY, "-y", "-v", "error",
                "-ss", f"{offset:.3f}", "-i", video_path, "-frames:v", "1", "-q:v", "3", poster_path,
            ]
        )

        with open(video_path, "rb") as file:
            video = ContentFile(file.read(), name="video.mp4")
        with open(poster_path, "rb") as file:
            poster = ContentFile(file.read(), name="poster.jpg")
        with Image.open(poster_path) as picture:
            thumbnail = make_thumbnail(picture.convert("RGB"))

    return ProcessedVideo(video, poster, thumbnail, result["width"], result["height"], result["duration"])
