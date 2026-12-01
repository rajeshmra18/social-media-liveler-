import os
import shutil
import tempfile
from datetime import timedelta
from unittest import skipUnless

from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from authentication.models import User
from earnings.models import AdView, Entry
from posts.media_processing import video_tools_available
from posts.tests import fake_video_file, image_file, video_file

from .models import Ad

TEMP_MEDIA = tempfile.mkdtemp()
LIST = reverse("ad-list")


def person(email, **fields):
    return User.objects.create_user(email=email, password="Str0ng-Passw0rd!", first_name="Asha", last_name="Nair", **fields)


def ad_of(owner, status=Ad.Status.PENDING, title="An ad"):
    ad = Ad(owner=owner, title=title, status=status)
    ad.media.name = f"ads/{owner.pk}/x.mp4"
    ad.save()
    return ad


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class AdTestCase(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self):
        self.asha = person("asha@example.com")
        self.ben = person("ben@example.com")
        self.boss = person("boss@example.com", is_staff=True, is_superuser=True)
        self.sign_in(self.asha)

    def sign_in(self, user):
        token, _ = Token.objects.get_or_create(user=user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

    def submit(self, media=None, title="Summer sale"):
        return self.client.post(LIST, {"title": title, "media": media or video_file()}, format="multipart")


class SubmitTests(AdTestCase):
    def test_needs_a_token(self):
        self.client.credentials()
        self.assertEqual(self.client.get(LIST).status_code, 401)
        self.assertEqual(self.submit().status_code, 401)

    def test_a_new_ad_waits_for_review(self):
        answer = self.submit()

        self.assertEqual(answer.status_code, 201, answer.data)
        self.assertEqual(answer.data["status"], "pending")
        self.assertEqual(answer.data["title"], "Summer sale")
        self.assertTrue(answer.data["media"].startswith("/media/ads/"), answer.data["media"])
        self.assertEqual(Ad.objects.get().owner, self.asha)

    def test_a_title_is_required(self):
        self.assertEqual(self.submit(title="   ").status_code, 400)
        self.assertEqual(self.client.post(LIST, {"media": fake_video_file()}, format="multipart").status_code, 400)
        self.assertEqual(Ad.objects.count(), 0)

    def test_it_must_be_a_video(self):
        answer = self.submit(image_file())

        self.assertEqual(answer.status_code, 400)
        self.assertIn("media", answer.data)
        self.assertEqual(Ad.objects.count(), 0)

    def test_a_video_is_required(self):
        self.assertEqual(self.client.post(LIST, {"title": "No file"}, format="multipart").status_code, 400)


class MyAdsTests(AdTestCase):
    def test_grouped_by_status_and_only_mine(self):
        pending = ad_of(self.asha)
        live = ad_of(self.asha, Ad.Status.LIVE)
        rejected = ad_of(self.asha, Ad.Status.REJECTED)
        ad_of(self.ben, Ad.Status.LIVE)

        groups = self.client.get(LIST).data

        self.assertEqual([ad["id"] for ad in groups["pending"]], [pending.id])
        self.assertEqual([ad["id"] for ad in groups["live"]], [live.id])
        self.assertEqual([ad["id"] for ad in groups["rejected"]], [rejected.id])
        self.assertEqual(groups["approved"], [])

    def test_removing_my_ad_removes_its_file(self):
        ad = Ad.objects.get(pk=self.submit().data["id"])
        path = ad.media.path
        self.assertTrue(os.path.exists(path))

        self.assertEqual(self.client.delete(reverse("ad-detail", args=[ad.id])).status_code, 204)

        self.assertFalse(Ad.objects.filter(pk=ad.pk).exists())
        self.assertFalse(os.path.exists(path))

    def test_i_cannot_remove_someone_elses_ad(self):
        ad = ad_of(self.ben)

        self.assertEqual(self.client.delete(reverse("ad-detail", args=[ad.id])).status_code, 404)
        self.assertTrue(Ad.objects.filter(pk=ad.pk).exists())


class ReviewTests(AdTestCase):
    def change(self, ad, status):
        return self.client.post(reverse("admin-api-ad-status", args=[ad.id]), {"status": status}, format="json")

    def test_only_staff_can_review(self):
        ad = ad_of(self.ben)

        self.assertEqual(self.client.get(reverse("admin-api-ads")).status_code, 403)
        self.assertEqual(self.change(ad, "approved").status_code, 403)
        self.client.credentials()
        self.assertEqual(self.client.get(reverse("admin-api-ads")).status_code, 401)
        self.assertEqual(Ad.objects.get(pk=ad.pk).status, "pending")

    def test_the_whole_way_from_pending_to_live_and_back(self):
        ad = ad_of(self.asha)
        self.sign_in(self.boss)

        for status in ("approved", "live", "approved"):
            answer = self.change(ad, status)
            self.assertEqual(answer.status_code, 200, status)
            self.assertEqual(answer.data["status"], status)

        ad.refresh_from_db()
        self.assertEqual(ad.reviewed_by, self.boss)
        self.assertIsNotNone(ad.reviewed_at)

    def test_rejecting_and_asking_again(self):
        ad = ad_of(self.asha)
        self.sign_in(self.boss)

        self.assertEqual(self.change(ad, "rejected").data["status"], "rejected")
        self.assertEqual(self.change(ad, "pending").data["status"], "pending")

    def test_steps_cannot_be_skipped(self):
        ad = ad_of(self.asha)
        self.sign_in(self.boss)

        self.assertEqual(self.change(ad, "live").status_code, 400)
        self.assertEqual(self.change(ad, "nonsense").status_code, 400)
        self.assertEqual(Ad.objects.get(pk=ad.pk).status, "pending")

    def test_the_list_filters_by_status_and_says_what_can_come_next(self):
        waiting = ad_of(self.asha)
        ad_of(self.ben, Ad.Status.LIVE)
        self.sign_in(self.boss)

        answer = self.client.get(reverse("admin-api-ads"), {"status": "pending"}).data

        self.assertEqual([row["id"] for row in answer["results"]], [waiting.id])
        self.assertEqual(answer["results"][0]["owner"]["email"], "asha@example.com")
        self.assertEqual(answer["results"][0]["next_statuses"], ["approved", "rejected"])
        self.assertEqual(answer["counts"]["pending"], 1)
        self.assertEqual(answer["counts"]["live"], 1)

    def test_the_web_panel_reviews_too(self):
        ad = ad_of(self.asha)
        self.client.force_login(self.boss)

        page = self.client.get(reverse("panel:ads"))
        self.assertContains(page, "An ad")
        self.client.post(reverse("panel:ad_status", args=[ad.id]), {"status": "approved"})
        self.assertEqual(Ad.objects.get(pk=ad.pk).status, "approved")

    def test_the_web_panel_keeps_members_out(self):
        ad = ad_of(self.asha)
        self.client.force_login(self.ben)

        self.assertRedirects(self.client.get(reverse("panel:ads")), reverse("panel:login"))
        self.client.post(reverse("panel:ad_status", args=[ad.id]), {"status": "approved"})
        self.assertEqual(Ad.objects.get(pk=ad.pk).status, "pending")


@skipUnless(video_tools_available(), "FFmpeg is needed to edit a video")
class EditingTests(AdTestCase):
    """The choices made in the upload popup are what gets saved, and so what is shown as the ad."""

    def submit_edited(self, **edits):
        media = video_file(seconds=4, size="360x640")
        return self.client.post(LIST, {"title": "Summer sale", "media": media, **edits}, format="multipart")

    def test_it_is_trimmed_to_the_chosen_part(self):
        response = self.submit_edited(trim_start=1, trim_end=3)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertAlmostEqual(response.data["duration"], 2, delta=0.2)

    def test_each_shape_gives_the_ad_that_shape(self):
        for aspect, ratio in {"landscape": 16 / 9, "portrait": 4 / 5, "square": 1, "tall": 9 / 16}.items():
            with self.subTest(aspect):
                response = self.submit_edited(aspect=aspect)
                self.assertEqual(response.status_code, 201, response.data)
                self.assertAlmostEqual(response.data["width"] / response.data["height"], ratio, delta=0.02)

    def test_the_original_shape_is_kept_by_default(self):
        response = self.submit_edited()
        self.assertEqual((response.data["width"], response.data["height"]), (360, 640))

    def test_the_shape_reaches_the_clips_feed(self):
        ad_id = self.submit_edited(aspect="landscape").data["id"]
        Ad.objects.filter(pk=ad_id).update(status=Ad.Status.LIVE)
        self.sign_in(self.ben)
        feed = self.client.get(reverse("ad-feed")).data["results"]
        self.assertEqual(feed[0]["id"], ad_id)
        self.assertAlmostEqual(feed[0]["width"] / feed[0]["height"], 16 / 9, delta=0.02)

    def test_a_shape_that_does_not_exist_is_refused(self):
        self.assertEqual(self.submit_edited(aspect="circle").status_code, 400)

    def test_the_end_must_come_after_the_start(self):
        self.assertEqual(self.submit_edited(trim_start=3, trim_end=1).status_code, 400)


class CampaignTests(AdTestCase):
    def setUp(self):
        super().setUp()
        self.ad = ad_of(self.asha, Ad.Status.APPROVED)

    def set_campaign(self, ad=None, **limits):
        self.sign_in(self.boss)
        return self.client.post(reverse("admin-api-ad-campaign", args=[(ad or self.ad).id]), limits, format="json")

    def set_status(self, status, ad=None):
        self.sign_in(self.boss)
        return self.client.post(reverse("admin-api-ad-status", args=[(ad or self.ad).id]), {"status": status}, format="json")

    def view(self, user, ad=None):
        """A person watches long enough for the view to count. Answers whether it paid."""
        ad = ad or self.ad
        self.sign_in(user)
        started = self.client.post(reverse("ad-watch", args=[ad.id]))
        if started.status_code != 200:
            return None
        AdView.objects.filter(user=user, ad=ad).update(started_at=timezone.now() - timedelta(seconds=60))
        return self.client.post(reverse("ad-watched", args=[ad.id])).data["rewarded"]

    def status(self):
        return Ad.objects.get(pk=self.ad.pk).status

    def test_only_staff_can_set_a_campaign(self):
        self.sign_in(self.asha)
        answer = self.client.post(reverse("admin-api-ad-campaign", args=[self.ad.id]), {"target_views": 5}, format="json")
        self.assertEqual(answer.status_code, 403)
        self.assertIsNone(Ad.objects.get(pk=self.ad.pk).target_views)

    def test_limits_are_whole_numbers_in_range(self):
        for bad in ({"target_views": 0}, {"target_views": "abc"}, {"run_days": -1}, {"run_days": 99999}):
            with self.subTest(bad):
                self.assertEqual(self.set_campaign(**bad).status_code, 400)

    def test_an_empty_limit_means_no_limit(self):
        self.set_campaign(target_views=5, run_days=2)
        answer = self.set_campaign(target_views=None, run_days="")
        self.assertEqual(answer.status_code, 200)
        self.assertIsNone(answer.data["target_views"])
        self.assertIsNone(answer.data["run_days"])

    def test_it_completes_at_its_target_and_never_pays_past_it(self):
        self.set_campaign(target_views=1)
        self.set_status("live")

        self.assertTrue(self.view(self.ben))
        self.assertEqual(self.status(), "completed")
        # Someone who started before it finished is not paid, and it has left the feed
        self.assertIsNone(self.view(person("cara@example.com")))
        self.assertEqual(AdView.objects.filter(ad=self.ad, counted_at__isnull=False).count(), 1)
        self.sign_in(self.ben)
        self.assertEqual(self.client.get(reverse("ad-feed")).data["results"], [])

    def test_a_view_already_started_is_not_paid_once_the_target_is_reached(self):
        self.set_campaign(target_views=1)
        self.set_status("live")
        cara = person("cara@example.com")
        self.sign_in(cara)
        self.client.post(reverse("ad-watch", args=[self.ad.id]))
        AdView.objects.filter(user=cara).update(started_at=timezone.now() - timedelta(seconds=60))

        self.assertTrue(self.view(self.ben))
        self.sign_in(cara)
        self.assertFalse(self.client.post(reverse("ad-watched", args=[self.ad.id])).data["rewarded"])
        self.assertEqual(Entry.objects.filter(user=cara).count(), 0)

    def test_the_days_count_from_going_live(self):
        self.set_campaign(run_days=3)
        self.assertIsNone(Ad.objects.get(pk=self.ad.pk).ends_at)

        self.set_status("live")
        ad = Ad.objects.get(pk=self.ad.pk)
        self.assertEqual(ad.ends_at, ad.started_at + timedelta(days=3))

    def test_it_completes_when_its_days_run_out(self):
        self.set_campaign(run_days=3)
        self.set_status("live")
        self.sign_in(self.ben)
        self.assertEqual(len(self.client.get(reverse("ad-feed")).data["results"]), 1)

        Ad.objects.filter(pk=self.ad.pk).update(ends_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.client.get(reverse("ad-feed")).data["results"], [])
        self.assertEqual(self.status(), "completed")

    def test_an_expired_ad_pays_nothing_even_before_anyone_lists_ads(self):
        self.set_status("live")
        self.sign_in(self.ben)
        self.client.post(reverse("ad-watch", args=[self.ad.id]))
        AdView.objects.filter(user=self.ben).update(started_at=timezone.now() - timedelta(seconds=60))
        Ad.objects.filter(pk=self.ad.pk).update(ends_at=timezone.now() - timedelta(seconds=1))

        self.assertFalse(self.client.post(reverse("ad-watched", args=[self.ad.id])).data["rewarded"])
        self.assertEqual(self.status(), "completed")

    def test_taking_it_down_does_not_restart_its_days(self):
        self.set_campaign(run_days=3)
        self.set_status("live")
        first_end = Ad.objects.get(pk=self.ad.pk).ends_at
        self.set_status("approved")
        self.set_status("live")
        self.assertEqual(Ad.objects.get(pk=self.ad.pk).ends_at, first_end)

    def test_lowering_the_target_below_its_views_finishes_it_at_once(self):
        self.set_status("live")
        self.assertTrue(self.view(self.ben))
        self.set_campaign(target_views=1)
        self.assertEqual(self.status(), "completed")

    def test_it_cannot_run_again_until_the_limit_is_raised(self):
        self.set_campaign(target_views=1)
        self.set_status("live")
        self.assertTrue(self.view(self.ben))

        refused = self.set_status("live")
        self.assertEqual(refused.status_code, 400)
        self.assertIn("target", refused.data["status"][0])
        self.assertEqual(self.status(), "completed")

        self.set_campaign(target_views=2)
        self.assertEqual(self.status(), "completed")
        self.assertEqual(self.set_status("live").status_code, 200)
        self.assertEqual(self.status(), "live")

    def test_the_admin_team_can_end_it_early(self):
        self.set_status("live")
        answer = self.set_status("completed")
        self.assertEqual(answer.data["status"], "completed")
        self.assertEqual(answer.data["actions"], [{"status": "live", "label": "Run again"}])

    def test_the_owner_sees_it_as_completed(self):
        self.set_status("live")
        self.set_status("completed")
        self.sign_in(self.asha)
        self.assertEqual([ad["id"] for ad in self.client.get(LIST).data["completed"]], [self.ad.id])

    def test_the_results_add_up(self):
        other = ad_of(self.asha, Ad.Status.LIVE, title="Another")
        self.set_status("live")
        self.assertTrue(self.view(self.ben))
        self.assertTrue(self.view(self.boss))
        self.assertTrue(self.view(self.ben, other))
        # Started but never counted
        cara = person("cara@example.com")
        self.sign_in(cara)
        self.client.post(reverse("ad-watch", args=[self.ad.id]))

        self.sign_in(self.boss)
        rows = self.client.get(reverse("admin-api-ads"), {"status": "live"}).data["results"]
        results = {row["id"]: row["results"] for row in rows}
        self.assertEqual(results[self.ad.id], {"plays": 3, "views": 2, "people": 2, "paid": "0.008"})
        self.assertEqual(results[other.id], {"plays": 1, "views": 1, "people": 1, "paid": "0.004"})

    def test_the_web_panel_sets_a_campaign_and_shows_results(self):
        self.client.force_login(self.boss)
        answer = self.client.post(
            reverse("panel:ad_campaign", args=[self.ad.id]), {"target_views": "500", "run_days": "7", "from": "approved"}
        )
        self.assertEqual(answer.status_code, 302)
        ad = Ad.objects.get(pk=self.ad.pk)
        self.assertEqual((ad.target_views, ad.run_days), (500, 7))

        page = self.client.get(reverse("panel:ads"), {"status": "approved"})
        self.assertContains(page, "0 of 500 views")
        self.assertContains(page, "$0.000 paid")

    def test_the_web_panel_refuses_a_bad_limit_and_keeps_members_out(self):
        self.client.force_login(self.boss)
        self.client.post(reverse("panel:ad_campaign", args=[self.ad.id]), {"target_views": "-4", "run_days": ""})
        self.assertIsNone(Ad.objects.get(pk=self.ad.pk).target_views)

        self.client.force_login(self.ben)
        self.client.post(reverse("panel:ad_campaign", args=[self.ad.id]), {"target_views": "5", "run_days": ""})
        self.assertIsNone(Ad.objects.get(pk=self.ad.pk).target_views)
