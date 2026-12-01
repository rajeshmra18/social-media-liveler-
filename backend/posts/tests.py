import io
import os
import shutil
import subprocess
import tempfile
from unittest.mock import patch

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from PIL import Image
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from authentication.models import User

from .media_processing import video_tools_available
from .models import Post

TEMP_MEDIA = tempfile.mkdtemp()


def image_file(name="photo.jpg", image_format="JPEG", size=(40, 50)):
    buffer = io.BytesIO()
    Image.new("RGB", size, "red").save(buffer, image_format)
    return SimpleUploadedFile(name, buffer.getvalue(), content_type=f"image/{image_format.lower()}")


_VIDEOS = {}


def make_video_bytes(seconds=3, size="320x240", rate=15, audio=True):
    """A real short video made with FFmpeg (a test pattern, with a tone when audio is True)."""
    key = (seconds, size, rate, audio)
    if key not in _VIDEOS:
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "clip.mp4")
            command = [settings.FFMPEG_BINARY, "-y", "-v", "error", "-f", "lavfi", "-i", f"testsrc=duration={seconds}:size={size}:rate={rate}"]
            if audio:
                command += ["-f", "lavfi", "-i", f"sine=frequency=440:duration={seconds}", "-c:a", "aac", "-shortest"]
            command += ["-c:v", "libx264", "-pix_fmt", "yuv420p", path]
            subprocess.run(command, check=True)
            with open(path, "rb") as file:
                _VIDEOS[key] = file.read()
    return _VIDEOS[key]


def fake_video_file(name="clip.mp4", size=2048):
    """Bytes that look like an MP4 at the start but are not a video."""
    return SimpleUploadedFile(name, b"\x00\x00\x00\x18ftypmp42" + b"\x00" * size, content_type="video/mp4")


def video_file(name="clip.mp4", **options):
    """A real video when FFmpeg is installed, so uploads can be processed; otherwise a stand-in."""
    if not video_tools_available():
        return fake_video_file(name)
    return SimpleUploadedFile(name, make_video_bytes(**options), content_type="video/mp4")


def make_user(email, **fields):
    return User.objects.create_user(email=email, password="Str0ng-Passw0rd!", first_name="Asha", last_name="Nair", **fields)


def sign_in(client, user):
    token, _ = Token.objects.get_or_create(user=user)
    client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class PostTestCase(APITestCase):
    list_url = reverse("post-list")

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self):
        self.user = make_user("asha@example.com")
        sign_in(self.client, self.user)

    def publish(self, media=None, **extra):
        data = {"media": media or image_file(), **extra}
        return self.client.post(self.list_url, data, format="multipart")


class CreatePostTests(PostTestCase):
    def test_needs_a_token(self):
        self.client.credentials()
        self.assertEqual(self.client.get(self.list_url).status_code, 401)
        self.assertEqual(self.client.post(self.list_url, {}, format="multipart").status_code, 401)

    def test_photo_post_with_caption(self):
        response = self.publish(caption="Sunset at the beach")

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["caption"], "Sunset at the beach")
        self.assertEqual(response.data["media_type"], "image")
        self.assertEqual((response.data["width"], response.data["height"]), (40, 50))
        self.assertTrue(response.data["media"].startswith("/media/posts/"), response.data["media"])
        self.assertEqual(response.data["author"]["id"], self.user.id)
        self.assertEqual(response.data["author"]["name"], "Asha Nair")
        self.assertTrue(response.data["is_mine"])
        self.assertEqual(Post.objects.filter(author=self.user).count(), 1)

    def test_caption_is_optional(self):
        response = self.publish()

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["caption"], "")

    def test_video_post(self):
        response = self.publish(video_file())

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["media_type"], "video")

    def test_media_is_required(self):
        response = self.client.post(self.list_url, {"caption": "no file"}, format="multipart")

        self.assertEqual(response.status_code, 400)
        self.assertIn("media", response.data)

    def test_other_file_types_are_refused(self):
        script = SimpleUploadedFile("run.jpg", b"#!/bin/sh\necho hi\n", content_type="image/jpeg")

        response = self.publish(script)

        self.assertEqual(response.status_code, 400)
        self.assertIn("media", response.data)
        self.assertEqual(Post.objects.count(), 0)

    def test_gif_is_refused(self):
        response = self.publish(image_file("a.gif", "GIF"))

        self.assertEqual(response.status_code, 400)

    def test_broken_photo_is_refused(self):
        broken = SimpleUploadedFile("a.jpg", b"\xff\xd8\xff" + b"not really a jpeg", content_type="image/jpeg")

        response = self.publish(broken)

        self.assertEqual(response.status_code, 400)
        self.assertIn("media", response.data)

    def test_the_file_decides_the_type_not_its_name(self):
        # A video named like a photo is still treated as a video
        response = self.publish(video_file("movie.jpg"))

        self.assertEqual(response.data["media_type"], "video")

    @patch("posts.serializers.MAX_IMAGE_BYTES", 100)
    def test_big_photo_is_refused(self):
        response = self.publish(image_file(size=(200, 200)))

        self.assertEqual(response.status_code, 400)
        self.assertIn("10 MB", str(response.data["media"]))

    @patch("posts.serializers.MAX_VIDEO_BYTES", 100)
    def test_big_video_is_refused(self):
        response = self.publish(video_file())

        self.assertEqual(response.status_code, 400)
        self.assertIn("50 MB", str(response.data["media"]))

    def test_caption_over_2200_characters_is_refused(self):
        response = self.publish(caption="x" * 2201)

        self.assertEqual(response.status_code, 400)
        self.assertIn("caption", response.data)

    def test_a_user_cannot_post_as_someone_else(self):
        other = make_user("other@example.com")

        response = self.publish(author=other.id)

        self.assertEqual(response.data["author"]["id"], self.user.id)


class FeedTests(PostTestCase):
    def make_posts(self, count, author=None):
        author = author or self.user
        return [Post.objects.create(author=author, media="posts/x.jpg", media_type="image", caption=f"post {i}") for i in range(count)]

    def test_feed_is_newest_first(self):
        first, second, third = self.make_posts(3)

        response = self.client.get(self.list_url)

        self.assertEqual([p["id"] for p in response.data["results"]], [third.id, second.id, first.id])

    def test_feed_shows_everyones_posts(self):
        other = make_user("other@example.com")
        self.make_posts(1)
        self.make_posts(1, author=other)

        response = self.client.get(self.list_url)

        self.assertEqual(len(response.data["results"]), 2)
        mine = [p["is_mine"] for p in response.data["results"]]
        self.assertCountEqual(mine, [True, False])

    def test_ten_at_a_time_with_a_cursor_for_the_rest(self):
        self.make_posts(25)

        page1 = self.client.get(self.list_url).data
        page2 = self.client.get(self.list_url, {"cursor": page1["next_cursor"]}).data
        page3 = self.client.get(self.list_url, {"cursor": page2["next_cursor"]}).data

        self.assertEqual([len(page1["results"]), len(page2["results"]), len(page3["results"])], [10, 10, 5])
        self.assertIsNone(page3["next_cursor"])
        ids = [p["id"] for page in (page1, page2, page3) for p in page["results"]]
        self.assertEqual(len(set(ids)), 25)
        self.assertEqual(ids, sorted(ids, reverse=True))

    def test_new_post_while_scrolling_does_not_repeat_or_skip(self):
        self.make_posts(12)
        page1 = self.client.get(self.list_url).data
        self.make_posts(1)  # arrives after the first page was loaded

        page2 = self.client.get(self.list_url, {"cursor": page1["next_cursor"]}).data

        seen = {p["id"] for p in page1["results"]}
        self.assertTrue(seen.isdisjoint({p["id"] for p in page2["results"]}))
        self.assertEqual(len(page2["results"]), 2)

    def test_feed_asks_the_database_the_same_number_of_times_for_any_size(self):
        self.make_posts(2)
        with self.assertNumQueries(3):  # the page of posts, their tagged people, and the signed-in user's token
            self.client.get(self.list_url)

        other = make_user("other@example.com")
        self.make_posts(8, author=other)
        with self.assertNumQueries(3):
            self.client.get(self.list_url)

    def test_filter_by_author_me_and_by_id(self):
        other = make_user("other@example.com")
        mine = self.make_posts(2)
        theirs = self.make_posts(3, author=other)

        only_mine = self.client.get(self.list_url, {"author": "me"}).data["results"]
        only_theirs = self.client.get(self.list_url, {"author": other.id}).data["results"]

        self.assertEqual({p["id"] for p in only_mine}, {p.id for p in mine})
        self.assertEqual({p["id"] for p in only_theirs}, {p.id for p in theirs})

    def test_profile_counts_include_the_post_count(self):
        self.make_posts(3)

        response = self.client.get(reverse("profile-me"))

        self.assertEqual(response.data["counts"]["posts"], 3)


class DeletePostTests(PostTestCase):
    def test_author_deletes_post_and_file(self):
        post = self.publish().data
        record = Post.objects.get(pk=post["id"])
        name = record.media.name
        self.assertTrue(record.media.storage.exists(name))

        response = self.client.delete(reverse("post-detail", args=[post["id"]]))

        self.assertEqual(response.status_code, 204)
        self.assertFalse(Post.objects.filter(pk=post["id"]).exists())
        self.assertFalse(record.media.storage.exists(name))

    def test_other_users_cannot_delete(self):
        post = self.publish().data
        sign_in(self.client, make_user("other@example.com"))

        response = self.client.delete(reverse("post-detail", args=[post["id"]]))

        self.assertEqual(response.status_code, 403)
        self.assertTrue(Post.objects.filter(pk=post["id"]).exists())

    def test_deleting_a_missing_post_is_a_404(self):
        self.assertEqual(self.client.delete(reverse("post-detail", args=[999])).status_code, 404)

    def test_deleting_needs_a_token(self):
        post = self.publish().data
        self.client.credentials()

        self.assertEqual(self.client.delete(reverse("post-detail", args=[post["id"]])).status_code, 401)

    def test_deleting_an_account_removes_its_post_files(self):
        record = Post.objects.get(pk=self.publish().data["id"])
        name = record.media.name
        self.assertTrue(record.media.storage.exists(name))

        self.user.delete()

        self.assertFalse(record.media.storage.exists(name))


class EditCaptionTests(PostTestCase):
    def setUp(self):
        super().setUp()
        self.post = self.publish(caption="old caption").data
        self.url = reverse("post-detail", args=[self.post["id"]])

    def test_author_changes_the_caption(self):
        response = self.client.patch(self.url, {"caption": "  new caption  "}, format="json")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["caption"], "new caption")
        self.assertEqual(Post.objects.get(pk=self.post["id"]).caption, "new caption")

    def test_caption_can_be_cleared(self):
        response = self.client.patch(self.url, {"caption": ""}, format="json")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["caption"], "")

    def test_only_the_caption_changes(self):
        before = Post.objects.get(pk=self.post["id"])
        name = before.media.name

        self.client.patch(self.url, {"caption": "edited", "media_type": "video", "author": 999}, format="json")

        after = Post.objects.get(pk=self.post["id"])
        self.assertEqual((after.media.name, after.media_type, after.author_id), (name, "image", self.user.id))

    def test_caption_is_required_and_limited(self):
        self.assertEqual(self.client.patch(self.url, {}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(self.url, {"caption": "x" * 2201}, format="json").status_code, 400)

    def test_other_users_cannot_edit(self):
        sign_in(self.client, make_user("other@example.com"))

        response = self.client.patch(self.url, {"caption": "hacked"}, format="json")

        self.assertEqual(response.status_code, 403)
        self.assertEqual(Post.objects.get(pk=self.post["id"]).caption, "old caption")

    def test_editing_needs_a_token_and_a_real_post(self):
        self.assertEqual(self.client.patch(reverse("post-detail", args=[999]), {"caption": "x"}, format="json").status_code, 404)
        self.client.credentials()
        self.assertEqual(self.client.patch(self.url, {"caption": "x"}, format="json").status_code, 401)


class DiscoverTests(PostTestCase):
    url = reverse("post-discover")

    def make_posts(self, count, author=None):
        author = author or self.user
        return [Post.objects.create(author=author, media="posts/x.jpg", media_type="image") for _ in range(count)]

    def all_pages(self, seed):
        ids, offset = [], 0
        while offset is not None:
            data = self.client.get(self.url, {"seed": seed, "offset": offset}).data
            ids += [post["id"] for post in data["results"]]
            offset = data["next_offset"]
        return ids

    def test_needs_a_token(self):
        self.client.credentials()
        self.assertEqual(self.client.get(self.url).status_code, 401)

    def test_everyones_posts_show_once_across_the_pages(self):
        other = make_user("other@example.com")
        mine = self.make_posts(14)
        theirs = self.make_posts(11, author=other)

        ids = self.all_pages(seed=42)

        self.assertEqual(len(ids), 25)
        self.assertEqual(set(ids), {post.id for post in mine + theirs})

    def test_pages_hold_ten_and_the_last_says_so(self):
        self.make_posts(23)

        first = self.client.get(self.url, {"seed": 7}).data
        last = self.client.get(self.url, {"seed": 7, "offset": 20}).data

        self.assertEqual(len(first["results"]), 10)
        self.assertEqual(first["next_offset"], 10)
        self.assertEqual(len(last["results"]), 3)
        self.assertIsNone(last["next_offset"])

    def test_one_seed_always_gives_the_same_order(self):
        self.make_posts(20)

        self.assertEqual(self.all_pages(seed=5), self.all_pages(seed=5))

    def test_a_new_seed_gives_a_new_order(self):
        self.make_posts(20)

        orders = {tuple(self.all_pages(seed=seed)) for seed in (1, 2, 3, 4)}

        self.assertGreater(len(orders), 1)

    def test_order_is_not_just_newest_first(self):
        posts = self.make_posts(20)

        ids = self.all_pages(seed=123456)

        self.assertNotEqual(ids, sorted((post.id for post in posts), reverse=True))
        self.assertNotEqual(ids, sorted(post.id for post in posts))

    def test_marks_which_posts_are_mine(self):
        other = make_user("other@example.com")
        self.make_posts(3)
        self.make_posts(3, author=other)

        results = self.client.get(self.url, {"seed": 9}).data["results"]

        self.assertEqual(sorted(post["is_mine"] for post in results), [False] * 3 + [True] * 3)

    def test_bad_numbers_are_refused(self):
        for params in ({"seed": "abc"}, {"offset": "-1"}, {"offset": "x"}):
            self.assertEqual(self.client.get(self.url, params).status_code, 400, params)

    def test_asks_the_database_the_same_number_of_times_for_any_size(self):
        self.make_posts(3)
        with self.assertNumQueries(3):  # the token, one page of posts with their authors, and their tagged people
            self.client.get(self.url, {"seed": 3})

        self.make_posts(20, author=make_user("other@example.com"))
        with self.assertNumQueries(3):
            self.client.get(self.url, {"seed": 3})

