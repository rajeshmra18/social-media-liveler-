from django.urls import reverse
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from authentication.models import User
from posts.models import Like, Post

from .tests import PASSWORD, person, post_by


def url(name, *args):
    return reverse(f"admin-api-{name}", args=args)


class AdminApiTestCase(APITestCase):
    def setUp(self):
        self.staff = person("staff@example.com", "Sam", "Staff", is_staff=True)
        self.boss = person("boss@example.com", "Bo", "Boss", is_staff=True, is_superuser=True)
        self.member = person("member@example.com", "Mia", "Member", phone_number="+919876543210")
        self.sign_in(self.staff)

    def sign_in(self, user):
        token, _ = Token.objects.get_or_create(user=user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")


class AccessTests(AdminApiTestCase):
    def addresses(self):
        return [url("dashboard"), url("users"), url("user", self.member.pk), url("reports")]

    def test_needs_a_token(self):
        self.client.credentials()
        for address in self.addresses():
            self.assertEqual(self.client.get(address).status_code, 401, address)

    def test_a_member_is_refused(self):
        self.sign_in(self.member)
        for address in self.addresses():
            self.assertEqual(self.client.get(address).status_code, 403, address)
        response = self.client.post(url("suspend", self.staff.pk), {"action": "suspend"})
        self.assertEqual(response.status_code, 403)
        self.assertTrue(User.objects.get(pk=self.staff.pk).is_active)

    def test_staff_get_every_answer(self):
        for address in self.addresses():
            self.assertEqual(self.client.get(address).status_code, 200, address)

    def test_my_profile_says_whether_i_am_staff(self):
        self.assertTrue(self.client.get("/api/profile/me/").data["is_staff"])
        self.assertFalse(self.client.get("/api/profile/me/").data["is_superuser"])

        self.sign_in(self.member)
        self.assertFalse(self.client.get("/api/profile/me/").data["is_staff"])


class UsersTests(AdminApiTestCase):
    def emails(self, **params):
        return {row["email"] for row in self.client.get(url("users"), params).data["results"]}

    def test_search_and_filter(self):
        self.assertEqual(self.emails(q="mia member"), {"member@example.com"})
        self.assertEqual(self.emails(q="98765"), {"member@example.com"})
        self.assertEqual(self.emails(status="staff"), {"staff@example.com", "boss@example.com"})

    def test_pages(self):
        for number in range(30):
            person(f"p{number}@example.com")

        first = self.client.get(url("users")).data
        second = self.client.get(url("users"), {"page": 2}).data

        self.assertEqual((first["count"], first["pages"], len(first["results"])), (33, 2, 25))
        self.assertEqual((second["page"], len(second["results"])), (2, 8))

    def test_roles(self):
        roles = {row["email"]: row["role"] for row in self.client.get(url("users")).data["results"]}

        self.assertEqual(roles["boss@example.com"], "admin")
        self.assertEqual(roles["staff@example.com"], "staff")
        self.assertEqual(roles["member@example.com"], "member")

    def test_payout_details_are_never_sent(self):
        User.objects.filter(pk=self.member.pk).update(payout_details="PAYOUT-SECRET")

        for address in (url("users"), url("user", self.member.pk), url("dashboard"), url("reports")):
            self.assertNotIn("PAYOUT-SECRET", self.client.get(address).content.decode(), address)


class SuspendTests(AdminApiTestCase):
    def change(self, target, action="suspend"):
        return self.client.post(url("suspend", target.pk), {"action": action}, format="json")

    def test_suspending_stops_the_app_and_restoring_lets_them_back(self):
        token = Token.objects.create(user=self.member)

        answer = self.change(self.member)

        self.assertEqual(answer.status_code, 200)
        self.assertFalse(answer.data["is_active"])
        self.assertFalse(Token.objects.filter(key=token.key).exists())
        login = {"email": "member@example.com", "password": PASSWORD}
        self.assertEqual(self.client_class().post("/api/auth/login/", login).status_code, 400)

        self.assertTrue(self.change(self.member, "restore").data["is_active"])
        self.assertEqual(self.client_class().post("/api/auth/login/", login).status_code, 200)

    def test_a_suspended_staff_account_loses_access_at_once(self):
        self.sign_in(self.boss)
        staff_token = Token.objects.get(user=self.staff)
        self.change(self.staff)

        self.client.credentials(HTTP_AUTHORIZATION=f"Token {staff_token.key}")
        self.assertEqual(self.client.get(url("dashboard")).status_code, 401)

    def test_the_action_must_be_named(self):
        self.assertEqual(self.client.post(url("suspend", self.member.pk), {}, format="json").status_code, 400)
        self.assertTrue(User.objects.get(pk=self.member.pk).is_active)

    def test_nobody_can_suspend_themself(self):
        answer = self.change(self.staff)

        self.assertEqual(answer.status_code, 403)
        self.assertTrue(User.objects.get(pk=self.staff.pk).is_active)

    def test_staff_cannot_suspend_staff_but_a_superuser_can(self):
        other = person("other@example.com", is_staff=True)

        self.assertEqual(self.change(other).status_code, 403)
        self.assertEqual(self.change(self.boss).status_code, 403)

        self.sign_in(self.boss)
        self.assertEqual(self.change(other).status_code, 200)

    def test_the_answer_says_what_i_may_do(self):
        mine = self.client.get(url("user", self.staff.pk)).data
        theirs = self.client.get(url("user", self.member.pk)).data

        self.assertFalse(mine["can_change"])
        self.assertTrue(mine["blocked_reason"])
        self.assertTrue(theirs["can_change"])
        self.assertIsNone(theirs["blocked_reason"])


class ReportTests(AdminApiTestCase):
    def test_numbers_and_top_lists(self):
        post = post_by(self.member, caption="Hello")
        Like.objects.create(user=self.staff, post=post)

        report = self.client.get(url("reports"), {"days": 7}).data

        self.assertEqual(report["days"], 7)
        self.assertEqual(report["totals"]["posts"], 1)
        self.assertEqual(report["totals"]["likes"], 1)
        self.assertEqual(len(report["rows"]), 7)
        self.assertEqual(len(report["charts"]), 3)
        self.assertEqual(report["top_posts"][0]["id"], post.id)
        self.assertEqual(report["top_posts"][0]["author"]["email"], "member@example.com")
        self.assertEqual(report["top_accounts"][0]["like_total"], 1)

    def test_a_strange_period_falls_back_to_30_days(self):
        self.assertEqual(self.client.get(url("reports"), {"days": "abc"}).data["days"], 30)
        self.assertEqual(self.client.get(url("reports"), {"days": 5}).data["days"], 30)

    def test_dashboard(self):
        Post.objects.count()
        data = self.client.get(url("dashboard")).data

        self.assertEqual(data["tiles"][0]["label"], "Accounts")
        self.assertEqual(data["tiles"][0]["value"], 3)
        self.assertEqual(len(data["charts"]), 2)
        self.assertEqual(len(data["newest"]), 3)
