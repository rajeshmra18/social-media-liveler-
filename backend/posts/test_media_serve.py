import os
import shutil
import tempfile

from django.http import Http404
from django.test import RequestFactory, SimpleTestCase, override_settings

from main.media_serve import serve_media

TEMP_MEDIA = tempfile.mkdtemp()
CONTENT = bytes(range(256)) * 4  # 1024 bytes, every byte different from its neighbours


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class ServeMediaTests(SimpleTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        os.makedirs(os.path.join(TEMP_MEDIA, "posts", "1"), exist_ok=True)
        with open(os.path.join(TEMP_MEDIA, "posts", "1", "clip.mp4"), "wb") as file:
            file.write(CONTENT)

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def get(self, path="posts/1/clip.mp4", **headers):
        request = RequestFactory().get("/media/" + path, **{f"HTTP_{key.upper()}": value for key, value in headers.items()})
        response = serve_media(request, path)
        body = b"".join(response.streaming_content) if response.streaming else response.content
        return response, body

    def test_whole_file_says_it_accepts_ranges(self):
        response, body = self.get()

        self.assertEqual(response.status_code, 200)
        self.assertEqual(body, CONTENT)
        self.assertEqual(response["Accept-Ranges"], "bytes")
        self.assertEqual(response["Content-Length"], "1024")
        self.assertEqual(response["Content-Type"], "video/mp4")

    def test_a_range_gets_only_that_part(self):
        response, body = self.get(range="bytes=0-9")

        self.assertEqual(response.status_code, 206)
        self.assertEqual(body, CONTENT[0:10])
        self.assertEqual(response["Content-Range"], "bytes 0-9/1024")
        self.assertEqual(response["Content-Length"], "10")

    def test_open_ended_range_runs_to_the_end(self):
        response, body = self.get(range="bytes=1000-")

        self.assertEqual(response.status_code, 206)
        self.assertEqual(body, CONTENT[1000:])
        self.assertEqual(response["Content-Range"], "bytes 1000-1023/1024")

    def test_suffix_range_is_the_last_bytes(self):
        response, body = self.get(range="bytes=-5")

        self.assertEqual(response.status_code, 206)
        self.assertEqual(body, CONTENT[-5:])

    def test_range_past_the_end_is_cut_to_the_file(self):
        response, body = self.get(range="bytes=1020-5000")

        self.assertEqual(response.status_code, 206)
        self.assertEqual(body, CONTENT[1020:])

    def test_range_starting_after_the_end_is_refused(self):
        response, _ = self.get(range="bytes=5000-6000")

        self.assertEqual(response.status_code, 416)
        self.assertEqual(response["Content-Range"], "bytes */1024")

    def test_nonsense_range_gets_the_whole_file(self):
        response, body = self.get(range="bytes=abc")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(body, CONTENT)

    def test_files_can_be_kept_for_good(self):
        response, _ = self.get()

        self.assertIn("immutable", response["Cache-Control"])

    def test_missing_files_and_paths_outside_the_folder_are_not_found(self):
        for path in ("posts/1/nothing.mp4", "../secret.txt", "posts/../../secret.txt", "posts/1"):
            with self.assertRaises(Http404, msg=path):
                self.get(path)
