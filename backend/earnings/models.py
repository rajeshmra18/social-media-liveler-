"""
Rewards for watching ads, and paying them out. Every change of a balance is one Entry row, so a balance can
always be explained line by line (proposal 3.8: auditable records).

Money is counted in mills, whole thousandths of a dollar, because one view earns less than a cent and
fractions of a cent must never be lost to rounding.
"""
from datetime import datetime, timezone as dt_timezone
from decimal import Decimal

from django.conf import settings
from django.db import models, transaction
from django.db.models import Count, OuterRef, Q, Subquery, Sum
from django.utils import timezone

from ads.models import Ad, counted_views
from authentication.models import User

# USD 2 per 500 eligible views (proposal 3.8, final client confirmation still open)
REWARD_MILLS_PER_VIEW = 4
# USD 50: from here the whole balance can be withdrawn at any time (proposal 3.8)
WITHDRAW_AT_MILLS = 50_000

# The rules below are ours until the client confirms them (proposal section 14)
# A view counts after this many seconds of the ad really playing, or the whole ad if it is shorter
WATCH_SECONDS = 5
# Each ad pays one account once per UTC day, and one account earns from this many views per UTC day
MAX_PAID_VIEWS_PER_DAY = 100
# Below USD 50, what was earned before this month unlocks on the 1st, if it is at least USD 1
UNLOCK_AT_MILLS = 1_000


def usd(mills):
    """Mills as dollars with three decimals, like "0.004". Sent as text so that no amount is ever rounded."""
    return str((Decimal(mills) / 1000).quantize(Decimal("0.001")))


class AdView(models.Model):
    """One account watching one ad on one UTC day. The ad's title stays here if the ad is later deleted."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="ad_views")
    ad = models.ForeignKey(Ad, on_delete=models.SET_NULL, null=True, related_name="views")
    ad_title = models.CharField(max_length=100)
    day = models.DateField()
    started_at = models.DateTimeField()
    # Set when the view became eligible
    counted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "ad", "day"], name="one_ad_view_per_day")]
        indexes = [models.Index(fields=["user", "day", "counted_at"], name="ad_view_user_day")]

    def __str__(self):
        return f"{self.user_id} watched {self.ad_title} on {self.day}"


class Withdrawal(models.Model):
    """A request to be paid. The amount leaves the balance at once and comes back if it is rejected."""

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PAID = "paid", "Paid"
        REJECTED = "rejected", "Rejected"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="withdrawals")
    amount_mills = models.PositiveIntegerField()
    # As they were when asked, so that a later edit cannot change where this one is paid
    payout_details = models.CharField(max_length=255)
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["status", "-created_at"], name="withdrawal_status")]
        constraints = [
            models.UniqueConstraint(
                fields=["user"], condition=models.Q(status="pending"), name="one_pending_withdrawal"
            )
        ]

    @property
    def amount_usd(self):
        return usd(self.amount_mills)

    def __str__(self):
        return f"Withdrawal {self.pk} of {self.amount_usd} by {self.user_id}"


class Entry(models.Model):
    """One change of someone's balance."""

    class Kind(models.TextChoices):
        VIEW = "view", "Ad view"
        WITHDRAWAL = "withdrawal", "Withdrawal"
        REFUND = "refund", "Withdrawal returned"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="earning_entries")
    kind = models.CharField(max_length=10, choices=Kind.choices)
    # Added to the balance, or taken from it when below zero
    amount_mills = models.IntegerField()
    ad_view = models.OneToOneField(AdView, on_delete=models.CASCADE, null=True, blank=True, related_name="entry")
    withdrawal = models.ForeignKey(Withdrawal, on_delete=models.CASCADE, null=True, blank=True, related_name="entries")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["user", "-created_at", "-id"], name="earning_entry_user")]

    def __str__(self):
        return f"{self.kind} {self.amount_mills} for {self.user_id}"


def _total(entries):
    return entries.aggregate(total=Sum("amount_mills"))["total"] or 0


def balance_of(user):
    return _total(Entry.objects.filter(user=user))


def utc_today():
    return timezone.now().date()  # the server runs in UTC (settings.TIME_ZONE)


def _earned_since(user, moment):
    return _total(Entry.objects.filter(user=user, kind=Entry.Kind.VIEW, created_at__gte=moment))


def earned_today(user):
    today = datetime.combine(utc_today(), datetime.min.time(), tzinfo=dt_timezone.utc)
    return _earned_since(user, today)


def withdrawable_mills(user):
    """
    What can be asked for now, in whole cents (the rest stays in the balance): everything from USD 50,
    and below that only what was earned before this month, once it reaches USD 1.
    """
    balance = balance_of(user)
    if balance >= WITHDRAW_AT_MILLS:
        amount = balance
    else:
        month_start = datetime.combine(utc_today().replace(day=1), datetime.min.time(), tzinfo=dt_timezone.utc)
        amount = balance - _earned_since(user, month_start)
        if amount < UNLOCK_AT_MILLS:
            return 0
    return amount - amount % 10


class WithdrawalRefused(Exception):
    """The reason, in words for the person asking."""


def _lock(user):
    """Only one change of this account's money at a time, so a balance cannot be spent or paid twice."""
    return User.objects.select_for_update().get(pk=user.pk)


def request_withdrawal(user):
    with transaction.atomic():
        user = _lock(user)
        details = user.payout_details.strip()
        if not details:
            raise WithdrawalRefused("Add your payout details first.")
        if Withdrawal.objects.filter(user=user, status=Withdrawal.Status.PENDING).exists():
            raise WithdrawalRefused("You already have a withdrawal waiting.")
        amount = withdrawable_mills(user)
        if not amount:
            raise WithdrawalRefused(f"You can withdraw from USD {WITHDRAW_AT_MILLS // 1000}.")
        withdrawal = Withdrawal.objects.create(user=user, amount_mills=amount, payout_details=details)
        Entry.objects.create(user=user, kind=Entry.Kind.WITHDRAWAL, amount_mills=-amount, withdrawal=withdrawal)
    return withdrawal


def review_withdrawal(withdrawal, new_status, reviewer):
    """Marks it paid, or rejects it and returns the money. Returns the reason when that is not allowed, else None."""
    if new_status not in (Withdrawal.Status.PAID, Withdrawal.Status.REJECTED):
        return "That step is not possible."
    if withdrawal.user_id == reviewer.pk:
        return "Someone else has to review your own withdrawal."
    with transaction.atomic():
        fresh = Withdrawal.objects.select_for_update().get(pk=withdrawal.pk)
        if fresh.status != Withdrawal.Status.PENDING:
            return "This withdrawal was already reviewed."
        fresh.status = new_status
        fresh.reviewed_by = reviewer
        fresh.reviewed_at = timezone.now()
        fresh.save(update_fields=["status", "reviewed_by", "reviewed_at"])
        if new_status == Withdrawal.Status.REJECTED:
            Entry.objects.create(
                user_id=fresh.user_id, kind=Entry.Kind.REFUND, amount_mills=fresh.amount_mills, withdrawal=fresh
            )
    withdrawal.refresh_from_db()
    return None


def seconds_to_watch(ad):
    return min(WATCH_SECONDS, ad.duration) if ad.duration else WATCH_SECONDS


def start_watching(user, ad):
    """The clock of the view starts here, on the server, so the app cannot claim a view it did not wait for."""
    day = utc_today()
    view, created = AdView.objects.get_or_create(
        user=user, ad=ad, day=day, defaults={"ad_title": ad.title, "started_at": timezone.now()}
    )
    if not created and view.counted_at is None:
        view.started_at = timezone.now()
        view.save(update_fields=["started_at"])
    return view


def finish_watching(user, ad):
    """
    Pays for the view when it is eligible. Returns True only the one time it pays. The ad is locked while
    this runs, so two people finishing together cannot go past its target views.
    """
    now = timezone.now()
    with transaction.atomic():
        user = _lock(user)
        view = AdView.objects.filter(user=user, ad=ad, day=utc_today()).first()
        if view is None or view.counted_at is not None:
            return False
        if (now - view.started_at).total_seconds() < seconds_to_watch(ad):
            return False
        paid_today = AdView.objects.filter(user=user, day=view.day, counted_at__isnull=False).count()
        if paid_today >= MAX_PAID_VIEWS_PER_DAY:
            return False
        ad = Ad.objects.select_for_update().get(pk=ad.pk)
        if ad.status == Ad.Status.COMPLETED:
            return False
        if ad.ends_at and ad.ends_at <= now:
            _complete(ad)
            return False
        views_so_far = counted_views(ad)
        if ad.target_views is not None and views_so_far >= ad.target_views:
            _complete(ad)
            return False
        view.counted_at = now
        view.save(update_fields=["counted_at"])
        Entry.objects.create(user=user, kind=Entry.Kind.VIEW, amount_mills=REWARD_MILLS_PER_VIEW, ad_view=view)
        if ad.target_views is not None and views_so_far + 1 >= ad.target_views:
            _complete(ad)
    return True


def _complete(ad):
    """A view can arrive after the ad was taken down; only a live ad moves on to completed."""
    if ad.status == Ad.Status.LIVE:
        ad.status = Ad.Status.COMPLETED
        ad.save(update_fields=["status"])


def ads_with_results(ads):
    """Adds to each ad how it has done: plays started, views counted, people reached, and rewards paid."""
    counted = Q(views__counted_at__isnull=False)
    paid = (
        Entry.objects.filter(kind=Entry.Kind.VIEW, ad_view__ad=OuterRef("pk"))
        .order_by()
        .values("ad_view__ad")
        .annotate(total=Sum("amount_mills"))
        .values("total")
    )
    return ads.annotate(
        plays=Count("views"),
        counted=Count("views", filter=counted),
        people=Count("views__user", filter=counted, distinct=True),
        paid_mills=Subquery(paid),
    )
