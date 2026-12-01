import os
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils import timezone


def ad_media_path(instance, filename):
    """Each upload gets a random name, so nobody can guess another ad's file address."""
    extension = os.path.splitext(filename)[1].lower()
    return f"ads/{instance.owner_id}/{uuid.uuid4().hex}{extension}"


class Ad(models.Model):
    """A video someone submits as an ad. The admin team reviews it before it can go live."""

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        LIVE = "live", "Live"
        REJECTED = "rejected", "Rejected"
        # Its campaign has finished: it reached its target views, ran out of days, or the admin team ended it
        COMPLETED = "completed", "Completed"

    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="ads")
    title = models.CharField(max_length=100)
    media = models.FileField(upload_to=ad_media_path)
    # A small picture and the cover picture of the video, when FFmpeg is there to make them
    thumbnail = models.ImageField(upload_to=ad_media_path, blank=True)
    poster = models.ImageField(upload_to=ad_media_path, blank=True)
    width = models.PositiveIntegerField(null=True, blank=True)
    height = models.PositiveIntegerField(null=True, blank=True)
    duration = models.FloatField(null=True, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    # The campaign, set by the admin team. Empty means no limit.
    target_views = models.PositiveIntegerField(null=True, blank=True)
    run_days = models.PositiveSmallIntegerField(null=True, blank=True)
    # When it first went live, and when its days run out (started_at + run_days)
    started_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    # Who last changed the status, and when
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["owner", "-created_at"], name="ad_owner_idx"),
            models.Index(fields=["status", "-created_at"], name="ad_status_idx"),
        ]

    def __str__(self):
        return f"Ad {self.pk}: {self.title}"


# The name of the button that moves an ad to each status
ACTION_LABELS = {
    Ad.Status.APPROVED: "Approve",
    Ad.Status.LIVE: "Put live",
    Ad.Status.REJECTED: "Reject",
    Ad.Status.PENDING: "Review again",
    Ad.Status.COMPLETED: "End campaign",
}

def action_label(current, next_status):
    if current == Ad.Status.LIVE and next_status == Ad.Status.APPROVED:
        return "Take down"
    if current == Ad.Status.COMPLETED:
        return "Run again"
    return ACTION_LABELS[next_status]


# Where the admin team can move an ad from each status
NEXT_STATUSES = {
    Ad.Status.PENDING: [Ad.Status.APPROVED, Ad.Status.REJECTED],
    Ad.Status.APPROVED: [Ad.Status.LIVE, Ad.Status.REJECTED],
    Ad.Status.LIVE: [Ad.Status.APPROVED, Ad.Status.COMPLETED],
    Ad.Status.REJECTED: [Ad.Status.PENDING],
    Ad.Status.COMPLETED: [Ad.Status.LIVE],
}

MOST_TARGET_VIEWS = 100_000_000
MOST_RUN_DAYS = 3650


def counted_views(ad):
    return ad.views.filter(counted_at__isnull=False).count()


def finished_reason(ad):
    """Why this ad's campaign cannot run (any more), or an empty text when it still can."""
    if ad.target_views is not None and counted_views(ad) >= ad.target_views:
        return "It has reached its target views. Raise the target to run it again."
    if ad.ends_at and ad.ends_at <= timezone.now():
        return "Its days have run out. Give it more days to run it again."
    return ""


def _set_end(ad):
    ad.ends_at = ad.started_at + timedelta(days=ad.run_days) if ad.started_at and ad.run_days else None


def running_ads():
    """Ads people can be shown now."""
    return Ad.objects.filter(status=Ad.Status.LIVE).exclude(ends_at__lte=timezone.now())


def complete_expired_ads():
    """Live ads whose days ran out. Nothing runs on a timer, so whoever lists ads calls this first."""
    Ad.objects.filter(status=Ad.Status.LIVE, ends_at__lte=timezone.now()).update(status=Ad.Status.COMPLETED)


def read_campaign_number(value, most, name):
    """A limit as sent by a form: empty means no limit, anything else must be a whole number from 1 to most."""
    if value is None or value == "":
        return None
    try:
        number = int(str(value).strip())
    except ValueError:
        raise ValueError(f"{name} must be a whole number.")
    if number < 1 or number > most:
        raise ValueError(f"{name} must be between 1 and {most:,}.")
    return number


def set_campaign(ad, target_views, run_days):
    """Changes the limits. A live ad that is now past them finishes at once."""
    ad.target_views = target_views
    ad.run_days = run_days
    _set_end(ad)
    if ad.status == Ad.Status.LIVE and finished_reason(ad):
        ad.status = Ad.Status.COMPLETED
    ad.save(update_fields=["target_views", "run_days", "ends_at", "status"])


def change_status(ad, new_status, reviewer):
    """Moves the ad on and records who did it. Returns False when that move is not allowed."""
    if new_status not in NEXT_STATUSES[ad.status]:
        return False
    if new_status == Ad.Status.LIVE:
        # The days count from the first time it goes live; taking it down does not stop them
        ad.started_at = ad.started_at or timezone.now()
        _set_end(ad)
        if finished_reason(ad):
            return False
    ad.status = new_status
    ad.reviewed_by = reviewer
    ad.reviewed_at = timezone.now()
    ad.save(update_fields=["status", "reviewed_by", "reviewed_at", "started_at", "ends_at"])
    return True


@receiver(post_delete, sender=Ad)
def delete_ad_files(sender, instance, **kwargs):
    """Whenever an ad goes (deleted by its owner, or with its owner's account), its files go too."""
    for field in (instance.media, instance.thumbnail, instance.poster):
        if field:
            field.delete(save=False)
