import io
import shutil
import tempfile
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from PIL import Image
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from .models import User

TEMP_MEDIA = tempfile.mkdtemp()


def image_file(name="photo.jpg", image_format="JPEG", size=(20, 20)):
    buffer = io.BytesIO()
    Image.new("RGB", size, "red").save(buffer, image_format)
    return SimpleUploadedFile(name, buffer.getvalue(), content_type=f"image/{image_format.lower()}")


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class ProfileTests(APITestCase):
    url = reverse("profile-me")

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self):
        self.user = User.objects.create_user(
            email="asha@example.com", password="Str0ng-Passw0rd!", first_name="Asha", last_name="Nair"
        )
        token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

    def test_profile_needs_a_token(self):
        self.client.credentials()
        self.assertEqual(self.client.get(self.url).status_code, 401)
        self.assertEqual(self.client.patch(self.url, {"bio": "x"}, format="json").status_code, 401)

    def test_get_returns_the_profile(self):
        response = self.client.get(self.url)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["first_name"], "Asha")
        self.assertEqual(response.data["email"], "asha@example.com")
        self.assertEqual(response.data["bio"], "")
        self.assertIsNone(response.data["profile_photo"])
        self.assertEqual(response.data["counts"], {"posts": 0, "following": 0, "followers": 0, "requests": 0})
        self.assertNotIn("password", response.data)

    def test_patch_changes_text_fields(self):
        response = self.client.patch(
            self.url,
            {"first_name": "Ashwin", "last_name": "Menon", "bio": "Hello there", "payout_details": "IBAN 123"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual((self.user.first_name, self.user.last_name), ("Ashwin", "Menon"))
        self.assertEqual(self.user.bio, "Hello there")
        self.assertEqual(self.user.payout_details, "IBAN 123")

    def test_patch_changes_only_the_fields_sent(self):
        self.client.patch(self.url, {"bio": "Just a bio"}, format="json")

        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, "Asha")
        self.assertEqual(self.user.bio, "Just a bio")

    def test_email_cannot_be_changed(self):
        self.client.patch(self.url, {"email": "other@example.com"}, format="json")

        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "asha@example.com")

    def test_blank_name_and_long_bio_are_refused(self):
        response = self.client.patch(self.url, {"first_name": "  ", "bio": "x" * 501}, format="json")

        self.assertEqual(response.status_code, 400)
        self.assertIn("first_name", response.data)
        self.assertIn("bio", response.data)

    def test_profile_belongs_to_the_signed_in_user_only(self):
        other = User.objects.create_user(email="other@example.com", password="Str0ng-Passw0rd!")
        other.bio = "private bio"
        other.save()

        self.assertEqual(self.client.get(self.url).data["email"], "asha@example.com")

    def test_photo_upload_returns_an_address_that_is_served(self):
        response = self.client.patch(self.url, {"profile_photo": image_file()}, format="multipart")

        self.assertEqual(response.status_code, 200)
        address = response.data["profile_photo"]
        self.assertTrue(address.startswith("/media/profile_photos/"), address)
        self.user.refresh_from_db()
        self.assertTrue(self.user.profile_photo.storage.exists(self.user.profile_photo.name))

    def test_new_photo_replaces_and_deletes_the_old_one(self):
        self.client.patch(self.url, {"profile_photo": image_file("a.png", "PNG")}, format="multipart")
        self.user.refresh_from_db()
        old_name = self.user.profile_photo.name

        self.client.patch(self.url, {"profile_photo": image_file("b.jpg")}, format="multipart")

        self.user.refresh_from_db()
        self.assertNotEqual(self.user.profile_photo.name, old_name)
        self.assertFalse(self.user.profile_photo.storage.exists(old_name))

    def test_text_edit_keeps_the_photo(self):
        self.client.patch(self.url, {"profile_photo": image_file()}, format="multipart")
        self.user.refresh_from_db()
        name = self.user.profile_photo.name

        self.client.patch(self.url, {"bio": "new bio"}, format="json")

        self.user.refresh_from_db()
        self.assertEqual(self.user.profile_photo.name, name)

    def test_file_that_is_not_an_image_is_refused(self):
        fake = SimpleUploadedFile("photo.jpg", b"not an image", content_type="image/jpeg")

        response = self.client.patch(self.url, {"profile_photo": fake}, format="multipart")

        self.assertEqual(response.status_code, 400)
        self.assertIn("profile_photo", response.data)

    def test_other_image_formats_are_refused(self):
        response = self.client.patch(
            self.url, {"profile_photo": image_file("a.gif", "GIF")}, format="multipart"
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("profile_photo", response.data)

    @patch("authentication.serializers.MAX_PHOTO_BYTES", 100)
    def test_photo_over_the_size_limit_is_refused(self):
        response = self.client.patch(
            self.url, {"profile_photo": image_file(size=(200, 200))}, format="multipart"
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("profile_photo", response.data)


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class PublicProfileTests(APITestCase):
    def setUp(self):
        self.me = User.objects.create_user(email="me@example.com", password="Str0ng-Passw0rd!", first_name="Me", last_name="One")
        self.ben = User.objects.create_user(
            email="ben@example.com", password="Str0ng-Passw0rd!", first_name="Ben", last_name="Cole", bio="Runner"
        )
        self.ben.payout_details = "secret account"
        self.ben.save()
        token = Token.objects.create(user=self.me)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

    def url(self, user_id):
        return reverse("profile-public", args=[user_id])

    def test_shows_name_bio_photo_and_counts(self):
        from posts.models import Post

        Post.objects.create(author=self.ben, media="posts/x.jpg", media_type="image")
        data = self.client.get(self.url(self.ben.id)).data

        self.assertEqual(data["name"], "Ben Cole")
        self.assertEqual(data["bio"], "Runner")
        self.assertIsNone(data["profile_photo"])
        self.assertEqual(data["counts"], {"posts": 1, "following": 0, "followers": 0})
        self.assertFalse(data["is_me"])

    def test_private_details_are_not_shown(self):
        data = self.client.get(self.url(self.ben.id)).data

        self.assertNotIn("email", data)
        self.assertNotIn("payout_details", data)

    def test_own_profile_says_it_is_mine(self):
        self.assertTrue(self.client.get(self.url(self.me.id)).data["is_me"])

    def test_unknown_or_closed_accounts_are_not_found(self):
        self.assertEqual(self.client.get(self.url(9999)).status_code, 404)
        User.objects.filter(pk=self.ben.pk).update(is_active=False)
        self.assertEqual(self.client.get(self.url(self.ben.id)).status_code, 404)

    def test_needs_a_token(self):
        self.client.credentials()
        self.assertEqual(self.client.get(self.url(self.ben.id)).status_code, 401)
