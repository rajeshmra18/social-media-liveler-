from datetime import timedelta

from django.core.cache import cache
from django.test import Client, TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.authtoken.models import Token

from authentication.models import Follow, User
from posts.models import Comment, Like, Post, PostView

PASSWORD = "Str0ng-Passw0rd!"


def person(email, first="Asha", last="Nair", **fields):
    return User.objects.create_user(email=email, password=PASSWORD, first_name=first, last_name=last, **fields)


def post_by(author, **fields):
    post = Post(author=author, media_type="image", **fields)
    post.media.name = "posts/x/x.jpg"
    post.save()
    return post


class PanelTestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.staff = person("staff@example.com", "Sam", "Staff", is_staff=True)
        self.boss = person("boss@example.com", "Bo", "Boss", is_staff=True, is_superuser=True)
        self.member = person("member@example.com", "Mia", "Member", phone_number="+919876543210")

    def sign_in(self, user=None):
        self.client.force_login(user or self.staff)


class AccessTests(PanelTestCase):
    pages = ["panel:dashboard", "panel:users", "panel:reports"]

    def test_pages_send_visitors_to_sign_in(self):
        for name in self.pages:
            response = self.client.get(reverse(name))
            self.assertRedirects(response, reverse("panel:login"))

    def test_a_member_cannot_see_the_panel(self):
        self.client.force_login(self.member)
        for name in self.pages:
            self.assertRedirects(self.client.get(reverse(name)), reverse("panel:login"))

    def test_staff_can_see_every_page(self):
        self.sign_in()
        for name in self.pages:
            self.assertEqual(self.client.get(reverse(name)).status_code, 200, name)
        self.assertEqual(self.client.get(reverse("panel:user", args=[self.member.pk])).status_code, 200)

    def test_staff_who_lose_the_role_are_out_at_once(self):
        self.sign_in()
        User.objects.filter(pk=self.staff.pk).update(is_staff=False)

        self.assertRedirects(self.client.get(reverse("panel:dashboard")), reverse("panel:login"))

    def test_pages_are_not_kept_by_the_browser(self):
        self.sign_in()
        self.assertIn("no-store", self.client.get(reverse("panel:dashboard"))["Cache-Control"])


class SignInTests(PanelTestCase):
    def attempt(self, email, password=PASSWORD):
        return self.client.post(reverse("panel:login"), {"email": email, "password": password})

    def test_staff_sign_in(self):
        self.assertRedirects(self.attempt("staff@example.com"), reverse("panel:dashboard"))

    def test_capitals_in_the_email_do_not_matter(self):
        self.assertRedirects(self.attempt("STAFF@example.com"), reverse("panel:dashboard"))

    def test_the_sign_in_ends_after_a_working_day(self):
        self.attempt("staff@example.com")
        self.assertEqual(self.client.session.get_expiry_age(), 8 * 60 * 60)

    def test_a_member_is_refused_with_the_same_message_as_a_wrong_password(self):
        member = self.attempt("member@example.com")
        wrong = self.attempt("staff@example.com", "wrong-password")

        self.assertEqual(member.status_code, 400)
        self.assertEqual(wrong.status_code, 400)
        self.assertEqual(member.context["error"], wrong.context["error"])
        self.assertNotIn("_auth_user_id", self.client.session)

    def test_suspended_staff_are_refused(self):
        User.objects.filter(pk=self.staff.pk).update(is_active=False)
        self.assertEqual(self.attempt("staff@example.com").status_code, 400)

    def test_too_many_wrong_passwords_lock_the_email_even_for_the_right_one(self):
        for _ in range(5):
            self.assertEqual(self.attempt("staff@example.com", "wrong").status_code, 400)

        self.assertEqual(self.attempt("staff@example.com").status_code, 429)

    def test_a_good_sign_in_clears_the_count(self):
        for _ in range(4):
            self.attempt("staff@example.com", "wrong")
        self.attempt("staff@example.com")
        self.client.post(reverse("panel:logout"))

        for _ in range(4):
            self.assertEqual(self.attempt("staff@example.com", "wrong").status_code, 400)

    def test_signing_out_needs_a_post(self):
        self.sign_in()
        self.assertEqual(self.client.get(reverse("panel:logout")).status_code, 405)
        self.client.post(reverse("panel:logout"))
        self.assertRedirects(self.client.get(reverse("panel:dashboard")), reverse("panel:login"))


class UsersTests(PanelTestCase):
    def names(self, **params):
        self.sign_in()
        page = self.client.get(reverse("panel:users"), params).context["page"]
        return {account.email for account in page}

    def test_search_by_full_name_email_and_phone(self):
        self.assertEqual(self.names(q="mia member"), {"member@example.com"})
        self.assertEqual(self.names(q="boss@"), {"boss@example.com"})
        self.assertEqual(self.names(q="98765"), {"member@example.com"})

    def test_filter_by_status(self):
        User.objects.filter(pk=self.member.pk).update(is_active=False)

        self.assertEqual(self.names(status="suspended"), {"member@example.com"})
        self.assertEqual(self.names(status="staff"), {"staff@example.com", "boss@example.com"})
        self.assertEqual(self.names(status="active"), {"staff@example.com", "boss@example.com"})

    def test_a_superuser_is_marked_admin_and_other_staff_staff(self):
        self.sign_in()

        admin_row = self.client.get(reverse("panel:users"), {"q": "boss@"})
        staff_row = self.client.get(reverse("panel:users"), {"q": "staff@"})
        member_row = self.client.get(reverse("panel:users"), {"q": "member@"})

        self.assertContains(admin_row, '<span class="badge plain">Admin</span>')
        self.assertNotContains(admin_row, '<span class="badge plain">Staff</span>')
        self.assertContains(staff_row, '<span class="badge plain">Staff</span>')
        self.assertNotContains(member_row, '<span class="badge plain">')

    def test_counts_on_the_list(self):
        self.sign_in()
        post_by(self.member)
        post_by(self.member)
        Follow.objects.create(follower=self.staff, following=self.member)
        Follow.objects.create(follower=self.boss, following=self.member, status=Follow.Status.PENDING)

        page = self.client.get(reverse("panel:users"), {"q": "member@"}).context["page"]

        self.assertEqual(page[0].post_total, 2)
        self.assertEqual(page[0].follower_total, 1)

    def test_payout_details_are_never_shown(self):
        User.objects.filter(pk=self.member.pk).update(payout_details="PAYOUT-SECRET")
        self.sign_in()

        self.assertNotContains(self.client.get(reverse("panel:user", args=[self.member.pk])), "PAYOUT-SECRET")
        self.assertNotContains(self.client.get(reverse("panel:users")), "PAYOUT-SECRET")

    def test_names_are_escaped(self):
        person("x@example.com", "<script>alert(1)</script>", "X")
        self.sign_in()

        response = self.client.get(reverse("panel:users"))
        self.assertNotContains(response, "<script>alert(1)</script>")
        self.assertContains(response, "&lt;script&gt;alert(1)")


class SuspendTests(PanelTestCase):
    def change(self, target, action="suspend"):
        return self.client.post(reverse("panel:set_suspended", args=[target.pk]), {"action": action})

    def is_active(self, user):
        return User.objects.get(pk=user.pk).is_active

    def test_suspending_stops_the_app_at_once(self):
        token = Token.objects.create(user=self.member)
        self.assertEqual(self.client.get("/api/auth/me/", HTTP_AUTHORIZATION=f"Token {token.key}").status_code, 200)
        self.sign_in()

        self.change(self.member)

        self.assertFalse(self.is_active(self.member))
        self.assertFalse(Token.objects.filter(user=self.member).exists())
        self.assertEqual(self.client.get("/api/auth/me/", HTTP_AUTHORIZATION=f"Token {token.key}").status_code, 401)
        answer = Client().post("/api/auth/login/", {"email": "member@example.com", "password": PASSWORD})
        self.assertEqual(answer.status_code, 400)

    def test_restoring_lets_them_sign_in_again(self):
        User.objects.filter(pk=self.member.pk).update(is_active=False)
        self.sign_in()

        self.change(self.member, "restore")

        self.assertTrue(self.is_active(self.member))
        answer = Client().post("/api/auth/login/", {"email": "member@example.com", "password": PASSWORD})
        self.assertEqual(answer.status_code, 200)

    def test_nobody_can_suspend_themself(self):
        self.sign_in(self.boss)
        self.change(self.boss)
        self.assertTrue(self.is_active(self.boss))

    def test_staff_cannot_suspend_other_staff_but_a_superuser_can(self):
        other = person("other@example.com", is_staff=True)
        self.sign_in()
        self.change(other)
        self.change(self.boss)
        self.assertTrue(self.is_active(other))
        self.assertTrue(self.is_active(self.boss))

        self.sign_in(self.boss)
        self.change(other)
        self.assertFalse(self.is_active(other))

    def test_a_member_cannot_suspend_anyone(self):
        self.client.force_login(self.member)
        self.change(self.staff)
        self.assertTrue(self.is_active(self.staff))

    def test_a_link_cannot_suspend(self):
        self.sign_in()
        self.assertEqual(self.client.get(reverse("panel:set_suspended", args=[self.member.pk])).status_code, 405)
        self.assertTrue(self.is_active(self.member))

    def test_a_request_from_another_site_is_refused(self):
        guarded = Client(enforce_csrf_checks=True)
        guarded.force_login(self.staff)

        response = guarded.post(reverse("panel:set_suspended", args=[self.member.pk]), {"action": "suspend"})

        self.assertEqual(response.status_code, 403)
        self.assertTrue(self.is_active(self.member))


class ReportTests(PanelTestCase):
    def report(self, days=7):
        self.sign_in()
        return self.client.get(reverse("panel:reports"), {"days": days}).context

    def test_totals_and_active_accounts(self):
        post = post_by(self.member)
        Like.objects.create(user=self.staff, post=post)
        Comment.objects.create(author=self.boss, post=post, text="Nice")
        PostView.objects.create(user=self.staff, post=post)

        report = self.report()["report"]

        self.assertEqual(report["totals"]["accounts"], 3)
        self.assertEqual(report["totals"]["posts"], 1)
        self.assertEqual(report["totals"]["likes"], 1)
        self.assertEqual(report["totals"]["comments"], 1)
        self.assertEqual(report["totals"]["views"], 1)
        self.assertEqual(report["active_accounts"], 3)
        self.assertEqual(report["per_hundred_views"], 200.0)

    def test_older_activity_is_left_out_of_the_period(self):
        post = post_by(self.member)
        Post.objects.filter(pk=post.pk).update(created_at=timezone.now() - timedelta(days=10))

        self.assertEqual(self.report(7)["report"]["totals"]["posts"], 0)
        self.assertEqual(self.report(30)["report"]["totals"]["posts"], 1)

    def test_one_row_for_each_day_newest_first(self):
        rows = self.report(30)["report"]["rows"]

        self.assertEqual(len(rows), 30)
        self.assertEqual(rows[0]["day"], timezone.now().date())
        self.assertGreater(rows[0]["day"], rows[-1]["day"])

    def test_most_engaged_posts_and_accounts(self):
        quiet = post_by(self.staff)
        busy = post_by(self.member)
        Like.objects.create(user=self.staff, post=busy)
        Like.objects.create(user=self.boss, post=busy)

        report = self.report()["report"]

        self.assertEqual([post.pk for post in report["top_posts"]], [busy.pk])
        self.assertNotIn(quiet.pk, [post.pk for post in report["top_posts"]])
        self.assertEqual(report["top_accounts"][0].like_total, 2)

    def test_a_strange_period_falls_back_to_30_days(self):
        self.assertEqual(self.report("abc")["days"], 30)
        self.assertEqual(self.report(5)["days"], 30)

    def test_empty_platform_does_not_break_the_charts(self):
        for name in ("panel:dashboard", "panel:reports"):
            self.sign_in()
            self.assertEqual(self.client.get(reverse(name)).status_code, 200)
        self.assertIsNone(self.report()["report"]["per_hundred_views"])
