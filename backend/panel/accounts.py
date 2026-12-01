"""The rules for finding and suspending accounts, shared by the web panel and the app's admin section."""
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.authtoken.models import Token

from ads.models import Ad
from authentication.models import Follow, User
from posts.models import Post, Story

from .reports import activity_report, last_days


def find_accounts(query="", status="all"):
    """Accounts matching the search, newest first, with how many posts and followers each has."""
    accounts = User.objects.order_by("-date_joined", "-id")
    # Every word must match somewhere, so "asha nair" finds Asha Nair
    for word in query.split():
        accounts = accounts.filter(
            Q(first_name__icontains=word)
            | Q(last_name__icontains=word)
            | Q(email__icontains=word)
            | Q(phone_number__icontains=word)
        )
    if status == "active":
        accounts = accounts.filter(is_active=True)
    elif status == "suspended":
        accounts = accounts.filter(is_active=False)
    elif status == "staff":
        accounts = accounts.filter(is_staff=True)
    return accounts.annotate(
        post_total=Count("posts", distinct=True),
        follower_total=Count("follower_links", filter=Q(follower_links__status=Follow.Status.ACCEPTED), distinct=True),
    )


def why_not_suspend(actor, target):
    """The reason this person may not suspend or restore that account, or None when they may."""
    if actor.pk == target.pk:
        return "You cannot change your own account here."
    if target.deleted_at:
        return "This account was deleted by its owner and cannot be restored."
    if (target.is_staff or target.is_superuser) and not actor.is_superuser:
        return "Only a superuser can change a staff account."
    return None


def set_suspended(account, suspended):
    account.is_active = not suspended
    account.save(update_fields=["is_active"])
    if suspended:
        # Signs them out of the app at once
        Token.objects.filter(user=account).delete()


def account_counts(account):
    return [
        ("Posts", account.posts.count()),
        ("Followers", account.follower_links.filter(status=Follow.Status.ACCEPTED).count()),
        ("Following", account.following_links.filter(status=Follow.Status.ACCEPTED).count()),
        ("Likes given", account.likes.count()),
        ("Comments", account.comments.count()),
        ("Live stories", account.stories.filter(expires_at__gt=timezone.now()).count()),
    ]


def dashboard_tiles():
    report = activity_report(last_days(7))
    return [
        {"label": "Accounts", "value": User.objects.count(), "note": f"{report['totals']['accounts']} new this week"},
        {"label": "Active this week", "value": report["active_accounts"], "note": "Posted, liked, commented or watched"},
        {"label": "Posts", "value": Post.objects.count(), "note": f"{report['totals']['posts']} new this week"},
        {"label": "Live stories", "value": Story.objects.filter(expires_at__gt=timezone.now()).count(), "note": "Not yet expired"},
        {"label": "Suspended", "value": User.objects.filter(is_active=False).count(), "note": "Cannot sign in"},
        {"label": "Ads to review", "value": Ad.objects.filter(status=Ad.Status.PENDING).count(), "note": "Waiting for approval"},
    ]
