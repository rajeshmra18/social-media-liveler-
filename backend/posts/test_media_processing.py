import io
import json
import os
import subprocess
import tempfile
from unittest import skipUnless

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image

from .media_processing import probe_video, video_tools_available
from .models import Post
from .tests import PostTestCase, TEMP_MEDIA, fake_video_file, image_file, make_video_bytes, video_file  # noqa: F401

NEEDS_FFMPEG = skipUnless(video_tools_available(), "FFmpeg is not installed")


def photo_of_size(size, orientation=None, name="big.jpg"):
    buffer = io.BytesIO()
    image = Image.new("RGB", size, "green")
    if orientation:
        exif = Image.Exif()
        exif[0x0112] = orientation
        image.save(buffer, "JPEG", exif=exif)
    else:
        image.save(buffer, "JPEG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/jpeg")


def probe_saved(post, field="media"):
    path = os.path.join(TEMP_MEDIA, getattr(post, field).name)
    return probe_video(path)


def streams_of(post):
    path = os.path.join(TEMP_MEDIA, post.media.name)
    out = subprocess.run(
        [settings.FFPROBE_BINARY, "-v", "error", "-print_format", "json", "-show_streams", path],
        capture_output=True,
        check=True,
    ).stdout
    return [stream["codec_type"] for stream in json.loads(out)["streams"]]


class PhotoOptimizingTests(PostTestCase):
    def test_big_photo_is_made_smaller_and_gets_a_thumbnail(self):
        response = self.publish(photo_of_size((3000, 2000)))

        self.assertEqual(response.status_code, 201)
        self.assertEqual((response.data["width"], response.data["height"]), (1440, 960))
        post = Post.objects.get(pk=response.data["id"])
        with Image.open(post.media.path) as saved:
            self.assertEqual(saved.size, (1440, 960))
        with Image.open(post.thumbnail.path) as thumb:
            self.assertEqual(thumb.size, (400, 267))
        self.assertTrue(response.data["thumbnail"].startswith("/media/posts/"))

    def test_small_photo_keeps_its_size(self):
        response = self.publish(photo_of_size((300, 200)))

        self.assertEqual((response.data["width"], response.data["height"]), (300, 200))

    def test_photo_turned_by_the_phone_is_turned_upright(self):
        # Orientation 6: the pixels are sideways and a note says to turn them a quarter
        response = self.publish(photo_of_size((600, 400), orientation=6))

        self.assertEqual((response.data["width"], response.data["height"]), (400, 600))

    def test_transparent_png_is_saved_as_jpeg(self):
        buffer = io.BytesIO()
        Image.new("RGBA", (50, 50), (255, 0, 0, 0)).save(buffer, "PNG")
        upload = SimpleUploadedFile("logo.png", buffer.getvalue(), content_type="image/png")

        response = self.publish(upload)

        self.assertEqual(response.status_code, 201)
        post = Post.objects.get(pk=response.data["id"])
        self.assertTrue(post.media.name.endswith(".jpg"))
        with Image.open(post.media.path) as saved:
            self.assertEqual(saved.format, "JPEG")
            self.assertEqual(saved.getpixel((10, 10)), (255, 255, 255))

    def test_photo_posts_have_no_poster_or_duration(self):
        response = self.publish(photo_of_size((100, 100)))

        self.assertIsNone(response.data["poster"])
        self.assertIsNone(response.data["duration"])


@NEEDS_FFMPEG
class VideoProcessingTests(PostTestCase):
    def post_video(self, **options):
        return self.publish(video_file(), **options)

    def test_video_is_saved_with_cover_and_thumbnail(self):
        response = self.post_video()

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["media_type"], "video")
        self.assertEqual((response.data["width"], response.data["height"]), (320, 240))
        self.assertAlmostEqual(response.data["duration"], 3.0, delta=0.3)
        self.assertTrue(response.data["poster"].startswith("/media/posts/"))
        self.assertTrue(response.data["thumbnail"].startswith("/media/posts/"))
        post = Post.objects.get(pk=response.data["id"])
        with Image.open(post.poster.path) as poster:
            self.assertEqual(poster.size, (320, 240))
        with open(post.media.path, "rb") as file:
            self.assertEqual(file.read(8)[4:8], b"ftyp")

    def test_trim_keeps_only_the_chosen_part(self):
        response = self.post_video(trim_start=1, trim_end=2.5)

        self.assertEqual(response.status_code, 201)
        self.assertAlmostEqual(response.data["duration"], 1.5, delta=0.3)

    def test_muting_removes_the_sound(self):
        with_sound = self.post_video()
        muted = self.post_video(muted="true")

        self.assertIn("audio", streams_of(Post.objects.get(pk=with_sound.data["id"])))
        self.assertNotIn("audio", streams_of(Post.objects.get(pk=muted.data["id"])))

    def test_crop_to_square_and_portrait(self):
        square = self.post_video(aspect="square")
        portrait = self.post_video(aspect="portrait")

        self.assertEqual(square.data["width"], square.data["height"])
        self.assertAlmostEqual(portrait.data["width"] / portrait.data["height"], 4 / 5, delta=0.02)

    def test_tall_crop_of_a_wide_video(self):
        response = self.publish(video_file(size="640x360"), aspect="tall")

        self.assertAlmostEqual(response.data["width"] / response.data["height"], 9 / 16, delta=0.02)
        self.assertEqual(response.data["width"] % 2, 0)

    def test_big_video_is_scaled_down(self):
        response = self.publish(video_file(size="1920x1080", seconds=1, rate=5))

        self.assertEqual(response.data["width"], 1080)

    def test_cover_frame_comes_from_the_chosen_time(self):
        early = self.post_video(cover_time=0)
        late = self.post_video(cover_time=2.5)

        first = Post.objects.get(pk=early.data["id"])
        second = Post.objects.get(pk=late.data["id"])
        with open(first.poster.path, "rb") as a, open(second.poster.path, "rb") as b:
            self.assertNotEqual(a.read(), b.read())

    def test_cover_time_outside_the_video_is_cut_to_fit(self):
        self.assertEqual(self.post_video(cover_time=99).status_code, 201)

    def test_videos_longer_than_90_seconds_must_be_trimmed(self):
        long = SimpleUploadedFile("long.mp4", make_video_bytes(seconds=100, size="64x64", rate=2, audio=False), content_type="video/mp4")

        refused = self.publish(long)
        accepted = self.publish(
            SimpleUploadedFile("long.mp4", make_video_bytes(seconds=100, size="64x64", rate=2, audio=False), content_type="video/mp4"),
            trim_start=0,
            trim_end=30,
        )

        self.assertEqual(refused.status_code, 400)
        self.assertIn("90 seconds", str(refused.data["media"]))
        self.assertEqual(accepted.status_code, 201)

    def test_bad_trim_values_are_refused(self):
        self.assertEqual(self.post_video(trim_start=2, trim_end=1).status_code, 400)
        self.assertEqual(self.post_video(trim_start=-1).status_code, 400)
        self.assertEqual(self.post_video(trim_start=50).status_code, 400)
        self.assertEqual(self.post_video(aspect="wide").status_code, 400)

    def test_a_file_that_only_looks_like_a_video_is_refused(self):
        response = self.publish(fake_video_file())

        self.assertEqual(response.status_code, 400)
        self.assertIn("media", response.data)
        self.assertEqual(Post.objects.count(), 0)

    def test_deleting_a_post_removes_all_its_files(self):
        post = Post.objects.get(pk=self.post_video().data["id"])
        paths = [post.media.path, post.poster.path, post.thumbnail.path]
        self.assertTrue(all(os.path.exists(path) for path in paths))

        post.delete()

        self.assertFalse(any(os.path.exists(path) for path in paths))


class WithoutFFmpegTests(PostTestCase):
    @override_settings(FFMPEG_BINARY=None, FFPROBE_BINARY=None)
    def test_video_is_kept_as_uploaded_when_ffmpeg_is_missing(self):
        response = self.publish(fake_video_file())

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["media_type"], "video")
        self.assertIsNone(response.data["poster"])
        self.assertIsNone(response.data["duration"])
