import re
from datetime import date, timedelta

from django.core import mail
from django.urls import reverse
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from .models import PasswordResetCode, User
from .password_reset import MAX_WRONG_ATTEMPTS

# Numbers taken from the examples that ship with the phone number library
INDIA_MOBILE = "98765 43210"  # +919876543210
US_NUMBER = "2015550123"  # +12015550123
UK_MOBILE = "07400 123456"  # +447400123456


def registration_data(**changes):
    data = {
        "first_name": "Asha",
        "last_name": "Nair",
        "email": "asha@example.com",
        "password": "Str0ng-Passw0rd!",
        "country_code": "IN",
        "phone_number": INDIA_MOBILE,
        "date_of_birth": "1995-04-12",
        "gender": "female",
    }
    data.update(changes)
    return data


class RegisterTests(APITestCase):
    url = reverse("register")

    def test_register_creates_user_and_returns_token(self):
        response = self.client.post(self.url, registration_data(), format="json")

        self.assertEqual(response.status_code, 201)
        user = User.objects.get(email="asha@example.com")
        self.assertEqual(response.data["token"], Token.objects.get(user=user).key)
        self.assertEqual(response.data["user"]["phone_number"], "+919876543210")
        self.assertEqual(response.data["user"]["dialing_code"], "+91")
        self.assertEqual(response.data["user"]["country_code"], "IN")
        self.assertNotIn("password", response.data["user"])
        self.assertTrue(user.check_password("Str0ng-Passw0rd!"))

    def test_phone_is_checked_against_the_selected_country(self):
        for country, number in (("IN", INDIA_MOBILE), ("US", US_NUMBER), ("GB", UK_MOBILE)):
            with self.subTest(country=country):
                response = self.client.post(
                    self.url,
                    registration_data(email=f"{country}@example.com", country_code=country, phone_number=number),
                    format="json",
                )
                self.assertEqual(response.status_code, 201, response.data)

        # An Indian number is not valid when the US is selected
        response = self.client.post(
            self.url, registration_data(email="x@example.com", country_code="US"), format="json"
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("phone_number", response.data)

    def test_too_short_phone_number_is_rejected(self):
        response = self.client.post(self.url, registration_data(phone_number="12345"), format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("phone_number", response.data)

    def test_unknown_country_is_rejected(self):
        response = self.client.post(self.url, registration_data(country_code="ZZ"), format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("country_code", response.data)

    def test_duplicate_email_ignores_letter_case(self):
        self.client.post(self.url, registration_data(), format="json")
        response = self.client.post(
            self.url,
            registration_data(email="ASHA@Example.com", phone_number="98765 43211"),
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.data)

    def test_duplicate_phone_number_is_rejected(self):
        self.client.post(self.url, registration_data(), format="json")
        # Same number typed with the national prefix 0 and a different email
        response = self.client.post(
            self.url, registration_data(email="other@example.com", phone_number="098765 43210"), format="json"
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("phone_number", response.data)

    def test_weak_passwords_are_rejected(self):
        for password in ("short1!", "password123", "12345678901", "asha@example.com"):
            with self.subTest(password=password):
                response = self.client.post(self.url, registration_data(password=password), format="json")
                self.assertEqual(response.status_code, 400)
                self.assertIn("password", response.data)

    def test_date_of_birth_cannot_be_in_the_future(self):
        tomorrow = (date.today() + timedelta(days=1)).isoformat()
        response = self.client.post(self.url, registration_data(date_of_birth=tomorrow), format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("date_of_birth", response.data)

    def test_all_errors_come_back_together(self):
        response = self.client.post(
            self.url,
            registration_data(email="not-an-email", password="short", phone_number="1"),
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual({"email", "password", "phone_number"}, set(response.data))

    def test_missing_fields_are_reported(self):
        response = self.client.post(self.url, {}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            {"first_name", "last_name", "email", "password", "country_code", "phone_number", "date_of_birth", "gender"},
            set(response.data),
        )

    def test_gender_must_be_one_of_the_choices(self):
        response = self.client.post(self.url, registration_data(gender="robot"), format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("gender", response.data)

    def test_old_token_in_header_does_not_block_registration(self):
        response = self.client.post(
            self.url, registration_data(), format="json", HTTP_AUTHORIZATION="Token not-a-real-token"
        )
        self.assertEqual(response.status_code, 201)


class LoginTests(APITestCase):
    url = reverse("login")

    def setUp(self):
        self.client.post(reverse("register"), registration_data(), format="json")

    def test_login_returns_token_and_user(self):
        response = self.client.post(
            self.url, {"email": "asha@example.com", "password": "Str0ng-Passw0rd!"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["token"])
        self.assertEqual(response.data["user"]["email"], "asha@example.com")

    def test_email_letter_case_does_not_matter(self):
        response = self.client.post(
            self.url, {"email": "ASHA@Example.COM", "password": "Str0ng-Passw0rd!"}, format="json"
        )
        self.assertEqual(response.status_code, 200)

    def test_wrong_password_and_unknown_email_get_the_same_error(self):
        wrong_password = self.client.post(
            self.url, {"email": "asha@example.com", "password": "wrong-password"}, format="json"
        )
        unknown_email = self.client.post(
            self.url, {"email": "nobody@example.com", "password": "Str0ng-Passw0rd!"}, format="json"
        )
        self.assertEqual(wrong_password.status_code, 400)
        self.assertEqual(wrong_password.data, unknown_email.data)

    def test_inactive_user_cannot_log_in(self):
        User.objects.filter(email="asha@example.com").update(is_active=False)
        response = self.client.post(
            self.url, {"email": "asha@example.com", "password": "Str0ng-Passw0rd!"}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_login_records_last_login(self):
        self.client.post(self.url, {"email": "asha@example.com", "password": "Str0ng-Passw0rd!"}, format="json")
        self.assertIsNotNone(User.objects.get(email="asha@example.com").last_login)


class SessionTests(APITestCase):
    def setUp(self):
        response = self.client.post(reverse("register"), registration_data(), format="json")
        self.token = response.data["token"]

    def test_me_needs_a_token(self):
        self.assertEqual(self.client.get(reverse("me")).status_code, 401)

    def test_me_returns_the_signed_in_user(self):
        response = self.client.get(reverse("me"), HTTP_AUTHORIZATION=f"Token {self.token}")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["email"], "asha@example.com")

    def test_logout_deletes_the_token(self):
        response = self.client.post(reverse("logout"), HTTP_AUTHORIZATION=f"Token {self.token}")
        self.assertEqual(response.status_code, 204)
        self.assertEqual(
            self.client.get(reverse("me"), HTTP_AUTHORIZATION=f"Token {self.token}").status_code, 401
        )


class SuperuserTests(APITestCase):
    def test_createsuperuser_works_without_phone_details(self):
        admin = User.objects.create_superuser(email="Admin@Example.com", password="Adm1n-Passw0rd!")
        self.assertEqual(admin.email, "admin@example.com")
        self.assertTrue(admin.is_staff and admin.is_superuser)
        self.assertEqual(admin.dialing_code, "")


NEW_PASSWORD = "N3w-Passw0rd-Here!"


class PasswordResetTests(APITestCase):
    def setUp(self):
        response = self.client.post(reverse("register"), registration_data(), format="json")
        self.old_token = response.data["token"]
        self.user = User.objects.get(email="asha@example.com")

    def request_code(self, email="asha@example.com"):
        return self.client.post(reverse("forgot-password"), {"email": email}, format="json")

    def emailed_code(self):
        return re.search(r"\b(\d{6})\b", mail.outbox[-1].body).group(1)

    def reset(self, code, password=NEW_PASSWORD, email="asha@example.com"):
        return self.client.post(
            reverse("reset-password"),
            {"email": email, "code": code, "new_password": password},
            format="json",
        )

    def test_known_email_gets_a_six_digit_code_by_email(self):
        response = self.request_code()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["asha@example.com"])
        self.assertRegex(mail.outbox[0].body, r"\b\d{6}\b")

    def test_unknown_email_gets_the_same_answer_and_no_email(self):
        known = self.request_code()
        unknown = self.request_code("nobody@example.com")
        self.assertEqual(unknown.status_code, 200)
        self.assertEqual(unknown.data, known.data)
        self.assertEqual(len(mail.outbox), 1)  # only the known email

    def test_code_is_not_stored_in_plain_text(self):
        self.request_code()
        record = PasswordResetCode.objects.get(user=self.user)
        self.assertNotIn(self.emailed_code(), record.code_hash)

    def test_second_request_within_a_minute_sends_nothing_new(self):
        self.request_code()
        self.request_code()
        self.assertEqual(len(mail.outbox), 1)

    def test_new_code_after_the_wait_replaces_the_old_one(self):
        self.request_code()
        first = self.emailed_code()
        PasswordResetCode.objects.update(created_at=timezone.now() - timedelta(minutes=2))
        self.request_code()
        second = self.emailed_code()
        self.assertEqual(len(mail.outbox), 2)
        if first != second:
            self.assertEqual(self.reset(first).status_code, 400)
        self.assertEqual(self.reset(second).status_code, 200)

    def test_reset_changes_the_password_and_signs_everyone_out(self):
        self.request_code()
        response = self.reset(self.emailed_code())
        self.assertEqual(response.status_code, 200)

        login = reverse("login")
        old = self.client.post(login, {"email": "asha@example.com", "password": "Str0ng-Passw0rd!"}, format="json")
        new = self.client.post(login, {"email": "asha@example.com", "password": NEW_PASSWORD}, format="json")
        self.assertEqual(old.status_code, 400)
        self.assertEqual(new.status_code, 200)
        # The token from before the reset no longer works
        me = self.client.get(reverse("me"), HTTP_AUTHORIZATION=f"Token {self.old_token}")
        self.assertEqual(me.status_code, 401)

    def test_code_works_only_once(self):
        self.request_code()
        code = self.emailed_code()
        self.assertEqual(self.reset(code).status_code, 200)
        again = self.reset(code, password="An0ther-Passw0rd!")
        self.assertEqual(again.status_code, 400)
        self.assertIn("code", again.data)

    def test_wrong_code_and_unknown_email_get_the_same_error(self):
        self.request_code()
        wrong = self.reset("000000" if self.emailed_code() != "000000" else "111111")
        unknown = self.reset(self.emailed_code(), email="nobody@example.com")
        self.assertEqual(wrong.status_code, 400)
        self.assertEqual(wrong.data, unknown.data)

    def test_code_stops_working_after_too_many_wrong_guesses(self):
        self.request_code()
        real = self.emailed_code()
        wrong = "000000" if real != "000000" else "111111"
        for _ in range(MAX_WRONG_ATTEMPTS):
            self.assertEqual(self.reset(wrong).status_code, 400)
        # Even the right code is refused now
        self.assertEqual(self.reset(real).status_code, 400)

    def test_expired_code_is_refused(self):
        self.request_code()
        PasswordResetCode.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.reset(self.emailed_code()).status_code, 400)

    def test_weak_new_password_is_refused_without_using_up_the_code(self):
        self.request_code()
        code = self.emailed_code()
        weak = self.reset(code, password="password123")
        self.assertEqual(weak.status_code, 400)
        self.assertIn("new_password", weak.data)
        self.assertEqual(self.reset(code).status_code, 200)

    def test_inactive_user_gets_no_code(self):
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        self.assertEqual(self.request_code().status_code, 200)
        self.assertEqual(len(mail.outbox), 0)
