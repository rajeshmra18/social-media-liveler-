from datetime import datetime, timedelta, timezone as dt_timezone
from unittest.mock import patch

from django.urls import reverse
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from ads.models import Ad
from authentication.models import User
from chat.models import Block

from .models import (
    MAX_PAID_VIEWS_PER_DAY,
    REWARD_MILLS_PER_VIEW,
    AdView,
    Entry,
    Withdrawal,
    balance_of,
    finish_watching,
    start_watching,
)


def person(email, first="Asha", **fields):
    return User.objects.create_user(email=email, password="Str0ng-Passw0rd!", first_name=first, last_name="Nair", **fields)


class EarningsTestCase(APITestCase):
    def setUp(self):
        self.asha = person("asha@example.com")
        self.owner = person("owner@example.com", "Owner")
        self.staff = person("staff@example.com", "Staff", is_staff=True)
        self.ad = self.make_ad("Shoes")
        self.sign_in(self.asha)

    def make_ad(self, title, status=Ad.Status.LIVE, owner=None, **fields):
        ad = Ad(owner=owner or self.owner, title=title, status=status, **fields)
        ad.media.name = "ads/x.mp4"
        ad.save()
        return ad

    def sign_in(self, user):
        token, _ = Token.objects.get_or_create(user=user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

    def give(self, mills, user=None, when=None):
        entry = Entry.objects.create(user=user or self.asha, kind=Entry.Kind.VIEW, amount_mills=mills)
        if when:
            Entry.objects.filter(pk=entry.pk).update(created_at=when)

    def rewind(self, seconds=10, user=None, ad=None):
        AdView.objects.filter(user=user or self.asha, ad=ad or self.ad).update(
            started_at=timezone.now() - timedelta(seconds=seconds)
        )

    def watch(self, ad=None):
        ad = ad or self.ad
        return self.client.post(reverse("ad-watch", args=[ad.pk]))

    def watched(self, ad=None):
        ad = ad or self.ad
        return self.client.post(reverse("ad-watched", args=[ad.pk]))

    def summary(self):
        return self.client.get(reverse("earnings")).data

    def withdraw(self):
        return self.client.post(reverse("earnings-withdraw"))


class FeedTests(EarningsTestCase):
    def feed(self):
        return [ad["id"] for ad in self.client.get(reverse("ad-feed")).data["results"]]

    def test_only_live_ads_of_others(self):
        self.make_ad("Waiting", Ad.Status.PENDING)
        self.make_ad("Approved", Ad.Status.APPROVED)
        self.make_ad("Mine", owner=self.asha)

        self.assertEqual(self.feed(), [self.ad.pk])

    def test_a_blocked_owners_ads_do_not_show(self):
        Block.objects.create(blocker=self.asha, blocked=self.owner)
        self.assertEqual(self.feed(), [])

    def test_ads_that_can_still_pay_come_first(self):
        watched = self.ad
        fresh = self.make_ad("Bags")
        start_watching(self.asha, watched)
        self.rewind()
        finish_watching(self.asha, watched)

        self.assertEqual(self.feed(), [fresh.pk, watched.pk])


class ViewTests(EarningsTestCase):
    def test_a_view_pays_four_mills_once_it_has_lasted(self):
        self.watch()
        self.rewind()

        response = self.watched()

        self.assertTrue(response.data["rewarded"])
        self.assertEqual(balance_of(self.asha), REWARD_MILLS_PER_VIEW)
        self.assertEqual(response.data["balance"], "0.004")

    def test_five_hundred_views_make_two_dollars(self):
        self.give(REWARD_MILLS_PER_VIEW * 500)
        self.assertEqual(self.summary()["balance"], "2.000")

    def test_claiming_too_early_pays_nothing(self):
        self.watch()

        self.assertFalse(self.watched().data["rewarded"])
        self.assertEqual(balance_of(self.asha), 0)

    def test_claiming_without_starting_pays_nothing(self):
        self.assertFalse(self.watched().data["rewarded"])
        self.assertEqual(balance_of(self.asha), 0)

    def test_starting_again_restarts_the_clock(self):
        self.watch()
        self.rewind()
        self.watch()

        self.assertFalse(self.watched().data["rewarded"])

    def test_a_short_ad_only_needs_its_own_length(self):
        short = self.make_ad("Short", duration=2.0)
        self.watch(short)
        self.rewind(3, ad=short)

        self.assertTrue(self.watched(short).data["rewarded"])

    def test_the_same_ad_pays_once_a_day(self):
        self.watch()
        self.rewind()
        self.watched()
        self.watch()
        self.rewind()

        self.assertFalse(self.watched().data["rewarded"])
        self.assertEqual(balance_of(self.asha), REWARD_MILLS_PER_VIEW)

    def test_the_same_ad_pays_again_the_next_utc_day(self):
        self.watch()
        self.rewind()
        self.watched()

        tomorrow = timezone.now() + timedelta(days=1)
        with patch("earnings.models.timezone.now", return_value=tomorrow):
            start_watching(self.asha, self.ad)
        AdView.objects.filter(day=tomorrow.date()).update(started_at=tomorrow - timedelta(seconds=10))
        with patch("earnings.models.timezone.now", return_value=tomorrow):
            self.assertTrue(finish_watching(self.asha, self.ad))
        self.assertEqual(balance_of(self.asha), REWARD_MILLS_PER_VIEW * 2)

    def test_your_own_ad_pays_nothing(self):
        mine = self.make_ad("Mine", owner=self.asha)

        self.assertEqual(self.watch(mine).status_code, 404)
        self.assertEqual(balance_of(self.asha), 0)

    def test_an_ad_that_is_not_live_cannot_be_started(self):
        self.assertEqual(self.watch(self.make_ad("Waiting", Ad.Status.PENDING)).status_code, 404)

    def test_the_daily_limit_stops_the_pay(self):
        today = timezone.now().date()
        for number in range(MAX_PAID_VIEWS_PER_DAY):
            AdView.objects.create(
                user=self.asha, ad=None, ad_title=str(number), day=today, started_at=timezone.now(), counted_at=timezone.now()
            )
        self.watch()
        self.rewind()

        self.assertFalse(self.watched().data["rewarded"])
        self.assertEqual(balance_of(self.asha), 0)

    def test_the_record_stays_after_the_ad_is_deleted(self):
        self.watch()
        self.rewind()
        self.watched()

        self.ad.delete()

        self.assertEqual(balance_of(self.asha), REWARD_MILLS_PER_VIEW)
        self.assertEqual(self.client.get(reverse("earnings-history")).data["results"][0]["ad_title"], "Shoes")

    def test_needs_a_token(self):
        self.client.credentials()
        self.assertEqual(self.watch().status_code, 401)
        self.assertEqual(self.client.get(reverse("earnings")).status_code, 401)


class SummaryTests(EarningsTestCase):
    def test_today_only_counts_today(self):
        self.give(500, when=timezone.now() - timedelta(days=2))
        self.give(30)

        data = self.summary()
        self.assertEqual(data["balance"], "0.530")
        self.assertEqual(data["today"], "0.030")

    def test_history_is_yours_newest_first(self):
        self.give(4)
        self.give(8)
        self.give(12, user=self.owner)

        amounts = [row["amount"] for row in self.client.get(reverse("earnings-history")).data["results"]]
        self.assertEqual(amounts, ["0.008", "0.004"])


class WithdrawTests(EarningsTestCase):
    def setUp(self):
        super().setUp()
        User.objects.filter(pk=self.asha.pk).update(payout_details="UPI asha@bank")
        self.asha.refresh_from_db()

    def test_below_fifty_this_months_earnings_stay_locked(self):
        self.give(49_999)

        self.assertEqual(self.summary()["withdrawable"], "0.000")
        self.assertEqual(self.withdraw().status_code, 400)
        self.assertFalse(Withdrawal.objects.exists())

    def test_from_fifty_the_balance_goes_in_whole_cents(self):
        self.give(50_004)

        self.assertEqual(self.summary()["withdrawable"], "50.000")
        response = self.withdraw()

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["balance"], "0.004")
        self.assertEqual(response.data["pending_withdrawal"], "50.000")

    def test_below_fifty_earlier_months_unlock_from_one_dollar(self):
        now = datetime(2026, 11, 15, 12, tzinfo=dt_timezone.utc)
        self.give(3_000, when=datetime(2026, 10, 20, tzinfo=dt_timezone.utc))
        self.give(2_000, when=datetime(2026, 11, 5, tzinfo=dt_timezone.utc))

        with patch("earnings.models.timezone.now", return_value=now):
            self.assertEqual(self.summary()["withdrawable"], "3.000")

    def test_a_small_unlocked_amount_stays_locked(self):
        now = datetime(2026, 11, 15, 12, tzinfo=dt_timezone.utc)
        self.give(999, when=datetime(2026, 10, 20, tzinfo=dt_timezone.utc))

        with patch("earnings.models.timezone.now", return_value=now):
            self.assertEqual(self.summary()["withdrawable"], "0.000")

    def test_needs_payout_details(self):
        User.objects.filter(pk=self.asha.pk).update(payout_details="  ")
        self.give(50_000)

        response = self.withdraw()
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data["detail"], "Add your payout details first.")

    def test_one_waiting_at_a_time(self):
        self.give(100_000)
        self.withdraw()
        self.give(60_000)

        self.assertEqual(self.withdraw().status_code, 400)
        self.assertEqual(Withdrawal.objects.count(), 1)

    def test_later_edits_do_not_change_where_it_is_paid(self):
        self.give(50_000)
        self.withdraw()
        User.objects.filter(pk=self.asha.pk).update(payout_details="Someone else")

        self.assertEqual(Withdrawal.objects.get().payout_details, "UPI asha@bank")


class ReviewTests(EarningsTestCase):
    def setUp(self):
        super().setUp()
        User.objects.filter(pk=self.asha.pk).update(payout_details="UPI asha@bank")
        self.give(50_000)
        self.withdraw()
        self.withdrawal = Withdrawal.objects.get()
        self.url = reverse("admin-api-withdrawal-status", args=[self.withdrawal.pk])
        self.sign_in(self.staff)

    def review(self, status):
        return self.client.post(self.url, {"status": status}, format="json")

    def test_only_staff_can_see_or_review(self):
        self.sign_in(self.asha)

        self.assertEqual(self.client.get(reverse("admin-api-withdrawals")).status_code, 403)
        self.assertEqual(self.review("paid").status_code, 403)
        self.assertEqual(Withdrawal.objects.get().status, "pending")

    def test_staff_see_where_to_pay(self):
        row = self.client.get(reverse("admin-api-withdrawals"), {"status": "pending"}).data["results"][0]

        self.assertEqual(row["payout_details"], "UPI asha@bank")
        self.assertEqual(row["amount"], "50.000")

    def test_paid_keeps_the_money_out_of_the_balance(self):
        self.assertEqual(self.review("paid").status_code, 200)

        withdrawal = Withdrawal.objects.get()
        self.assertEqual(withdrawal.status, "paid")
        self.assertEqual(withdrawal.reviewed_by, self.staff)
        self.assertEqual(balance_of(self.asha), 0)

    def test_rejected_returns_the_money(self):
        self.assertEqual(self.review("rejected").status_code, 200)

        self.assertEqual(balance_of(self.asha), 50_000)
        self.assertEqual(Entry.objects.filter(kind=Entry.Kind.REFUND).count(), 1)

    def test_it_can_only_be_reviewed_once(self):
        self.review("rejected")

        self.assertEqual(self.review("rejected").status_code, 400)
        self.assertEqual(self.review("paid").status_code, 400)
        self.assertEqual(balance_of(self.asha), 50_000)

    def test_nobody_reviews_their_own(self):
        User.objects.filter(pk=self.staff.pk).update(payout_details="Staff bank")
        self.give(50_000, user=self.staff)
        self.client.post(reverse("earnings-withdraw"))
        own = Withdrawal.objects.get(user=self.staff)

        response = self.client.post(
            reverse("admin-api-withdrawal-status", args=[own.pk]), {"status": "paid"}, format="json"
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Withdrawal.objects.get(pk=own.pk).status, "pending")

    def test_an_unknown_step_changes_nothing(self):
        self.assertEqual(self.review("pending").status_code, 400)
        self.assertEqual(Withdrawal.objects.get().status, "pending")
