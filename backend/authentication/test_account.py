from django.urls import reverse
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from ads.models import Ad
from chat.models import Conversation, Message
from earnings.models import Withdrawal
from panel.accounts import why_not_suspend
from posts.models import Comment, Like, Post

from .login_lock import LOGIN_TRIES
from .models import Follow, User
from .tests import INDIA_MOBILE, US_NUMBER, registration_data

PASSWORD = "Str0ng-Passw0rd!"


def person(email, first="Asha", **fields):
    return User.objects.create_user(email=email, password=PASSWORD, first_name=first, last_name="Nair", **fields)


class LoginLockTests(APITestCase):
    url = reverse("login")

    def setUp(self):
        person("asha@example.com")

    def login(self, password, email="asha@example.com"):
        return self.client.post(self.url, {"email": email, "password": password}, format="json")

    def test_five_wrong_passwords_lock_the_account_even_for_the_right_one(self):
        for _ in range(LOGIN_TRIES):
            self.assertEqual(self.login("wrong").status_code, 400)
        response = self.login(PASSWORD)
        self.assertEqual(response.status_code, 429)
        self.assertIn("15 minutes", response.data["detail"])

    def test_a_right_password_clears_the_count(self):
        for _ in range(LOGIN_TRIES - 1):
            self.login("wrong")
        self.assertEqual(self.login(PASSWORD).status_code, 200)
        for _ in range(LOGIN_TRIES - 1):
            self.login("wrong")
        self.assertEqual(self.login(PASSWORD).status_code, 200)

    def test_the_lock_is_per_email(self):
        person("ben@example.com", "Ben")
        for _ in range(LOGIN_TRIES):
            self.login("wrong")
        self.assertEqual(self.login(PASSWORD, "ben@example.com").status_code, 200)

    def test_capitals_in_the_email_count_as_the_same_account(self):
        for _ in range(LOGIN_TRIES):
            self.login("wrong", "ASHA@example.com")
        self.assertEqual(self.login(PASSWORD).status_code, 429)

    def test_an_empty_field_is_not_a_wrong_password(self):
        for _ in range(LOGIN_TRIES + 1):
            self.assertEqual(self.client.post(self.url, {"email": "asha@example.com"}, format="json").status_code, 400)
        self.assertEqual(self.login(PASSWORD).status_code, 200)


class EditProfileDetailsTests(APITestCase):
    url = reverse("profile-me")

    def setUp(self):
        self.user = person("asha@example.com", country_code="IN", phone_number="+919876543210")
        self.client.force_authenticate(self.user)

    def edit(self, **changes):
        return self.client.patch(self.url, changes, format="json")

    def test_profile_shows_phone_and_birth_date(self):
        self.user.date_of_birth = "1995-04-12"
        self.user.save()
        data = self.client.get(self.url).data
        self.assertEqual(data["country_code"], "IN")
        self.assertEqual(data["phone_number"], "+919876543210")
        self.assertEqual(data["phone_national"], "9876543210")
        self.assertEqual(data["date_of_birth"], "1995-04-12")

    def test_email_change_needs_the_current_password(self):
        response = self.edit(email="new@example.com")
        self.assertEqual(response.status_code, 400)
        self.assertIn("current_password", response.data)

        response = self.edit(email="new@example.com", current_password="wrong")
        self.assertEqual(response.status_code, 400)

        response = self.edit(email="New@Example.com", current_password=PASSWORD)
        self.assertEqual(response.status_code, 200, response.data)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "new@example.com")

    def test_sending_the_same_email_needs_no_password(self):
        self.assertEqual(self.edit(email="ASHA@example.com", first_name="Asha").status_code, 200)

    def test_email_of_another_account_is_refused(self):
        person("ben@example.com", "Ben")
        response = self.edit(email="ben@example.com", current_password=PASSWORD)
        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.data)

    def test_phone_is_checked_against_its_country(self):
        response = self.edit(country_code="US", phone_number=US_NUMBER)
        self.assertEqual(response.status_code, 200, response.data)
        self.user.refresh_from_db()
        self.assertEqual((self.user.country_code, self.user.phone_number), ("US", "+12015550123"))

        self.assertEqual(self.edit(country_code="US", phone_number=INDIA_MOBILE).status_code, 400)

    def test_a_number_alone_uses_the_saved_country(self):
        self.assertEqual(self.edit(phone_number="98765 43211").status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.phone_number, "+919876543211")

    def test_a_country_alone_is_refused(self):
        response = self.edit(country_code="US")
        self.assertEqual(response.status_code, 400)
        self.assertIn("phone_number", response.data)

    def test_a_number_taken_by_another_account_is_refused(self):
        person("ben@example.com", "Ben", country_code="US", phone_number="+12015550123")
        self.assertEqual(self.edit(country_code="US", phone_number=US_NUMBER).status_code, 400)

    def test_birth_date_cannot_be_in_the_future(self):
        self.assertEqual(self.edit(date_of_birth="2999-01-01").status_code, 400)
        self.assertEqual(self.edit(date_of_birth="1990-02-03").status_code, 200)


class DeleteAccountTests(APITestCase):
    url = reverse("profile-delete")

    def setUp(self):
        self.client.post(reverse("register"), registration_data(), format="json")
        self.user = User.objects.get(email="asha@example.com")
        self.user.payout_details = "UPI asha@bank"
        self.user.bio = "Hello"
        self.user.save()
        self.ben = person("ben@example.com", "Ben")
        self.client.force_authenticate(self.user)

    def delete(self, password=PASSWORD):
        return self.client.post(self.url, {"password": password}, format="json")

    def test_wrong_password_changes_nothing(self):
        response = self.delete("wrong")
        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_active)

    def test_wrong_passwords_lock_it(self):
        for _ in range(LOGIN_TRIES):
            self.delete("wrong")
        self.assertEqual(self.delete().status_code, 429)
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_active)

    def test_deleting_removes_personal_details_and_content(self):
        mine = Post.objects.create(author=self.user, media="posts/a.jpg", media_type="image", caption="mine")
        bens = Post.objects.create(author=self.ben, media="posts/b.jpg", media_type="image", caption="ben")
        Like.objects.create(user=self.user, post=bens)
        Comment.objects.create(author=self.user, post=bens, text="nice")
        Follow.objects.create(follower=self.user, following=self.ben)
        Follow.objects.create(follower=self.ben, following=self.user)
        chat = Conversation.objects.create(user_low=self.user, user_high=self.ben)
        Message.objects.create(conversation=chat, sender=self.user, text="hi")

        self.assertEqual(self.delete().status_code, 204)

        self.user.refresh_from_db()
        self.assertFalse(self.user.is_active)
        self.assertIsNotNone(self.user.deleted_at)
        self.assertFalse(self.user.has_usable_password())
        self.assertEqual(self.user.email, f"deleted-{self.user.pk}@deleted.invalid")
        self.assertIsNone(self.user.phone_number)
        self.assertIsNone(self.user.date_of_birth)
        self.assertEqual((self.user.bio, self.user.payout_details), ("", ""))
        self.assertFalse(Post.objects.filter(pk=mine.pk).exists())
        self.assertTrue(Post.objects.filter(pk=bens.pk).exists())
        bens.refresh_from_db()
        self.assertEqual((bens.like_count, bens.comment_count), (0, 0))
        self.assertFalse(Follow.objects.filter(follower=self.ben).exists())
        self.assertFalse(Conversation.objects.exists())
        self.assertFalse(Token.objects.filter(user=self.user).exists())

    def test_email_and_phone_can_register_again(self):
        self.delete()
        self.client.force_authenticate(None)
        response = self.client.post(reverse("register"), registration_data(), format="json")
        self.assertEqual(response.status_code, 201, response.data)

    def test_withdrawals_stay_as_records(self):
        paid = Withdrawal.objects.create(
            user=self.user, amount_mills=50000, payout_details="UPI", status=Withdrawal.Status.PAID
        )
        self.assertEqual(self.delete().status_code, 204)
        self.assertTrue(Withdrawal.objects.filter(pk=paid.pk).exists())

    def test_a_pending_withdrawal_blocks_it(self):
        Withdrawal.objects.create(user=self.user, amount_mills=50000, payout_details="UPI")
        response = self.delete()
        self.assertEqual(response.status_code, 409)
        self.assertIn("withdrawal", response.data["detail"])

    def test_staff_accounts_are_closed_by_an_administrator(self):
        self.user.is_staff = True
        self.user.save()
        self.assertEqual(self.delete().status_code, 409)

    def test_ads_never_shown_go_and_a_live_one_stops(self):
        waiting = Ad.objects.create(owner=self.user, title="Waiting", media="ads/a.mp4")
        live = Ad.objects.create(owner=self.user, title="Live", media="ads/b.mp4", status=Ad.Status.LIVE)
        self.delete()
        self.assertFalse(Ad.objects.filter(pk=waiting.pk).exists())
        live.refresh_from_db()
        self.assertEqual(live.status, Ad.Status.COMPLETED)

    def test_the_panel_cannot_restore_it(self):
        self.delete()
        admin = User.objects.create_superuser(email="admin@example.com", password=PASSWORD)
        self.user.refresh_from_db()
        self.assertIn("deleted", why_not_suspend(admin, self.user))
