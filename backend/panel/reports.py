"""
The numbers behind the panel's dashboard and reports. A day runs from midnight to midnight UTC, as the
daily likes do. Deleted posts and accounts take their likes, comments and views with them, so older days
can go down over time.
"""
import math
from datetime import datetime, timedelta, timezone as dt_timezone

from django.db.models import Count, F, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone

from authentication.models import Follow, User
from posts.models import Comment, Like, Post, PostView, StoryView

# The periods a report can show, in days
RANGES = [7, 30, 90]
TOP_ROWS = 5


def last_days(count):
    """The days of the period, oldest first, ending today."""
    today = timezone.now().astimezone(dt_timezone.utc).date()
    return [today - timedelta(days=back) for back in range(count - 1, -1, -1)]


def _start_of(day):
    return datetime(day.year, day.month, day.day, tzinfo=dt_timezone.utc)


def _per_day(queryset, field, start):
    rows = (
        queryset.filter(**{f"{field}__gte": start})
        .annotate(day=TruncDate(field, tzinfo=dt_timezone.utc))
        .values("day")
        .annotate(total=Count("pk"))
        .order_by()
    )
    return {row["day"]: row["total"] for row in rows}


def _nice_top(value):
    """A round number at or above the value, for the top of a chart."""
    if value <= 1:
        return 1
    size = 10 ** math.floor(math.log10(value))
    for step in (1, 2, 5, 10):
        if value <= step * size:
            return step * size
    return 10 * size


def _short_date(day):
    return f"{day.day} {day:%b}"


def daily_activity(days):
    """One row for each day: how many accounts, posts, likes, comments, views and follows it had."""
    start = _start_of(days[0])
    sources = {
        "accounts": _per_day(User.objects.all(), "date_joined", start),
        "posts": _per_day(Post.objects.all(), "created_at", start),
        "likes": _per_day(Like.objects.all(), "created_at", start),
        "comments": _per_day(Comment.objects.all(), "created_at", start),
        "views": _per_day(PostView.objects.all(), "created_at", start),
        "follows": _per_day(Follow.objects.filter(status=Follow.Status.ACCEPTED), "created_at", start),
    }
    return [
        {"day": day, "label": _short_date(day), **{name: counts.get(day, 0) for name, counts in sources.items()}}
        for day in days
    ]


def _chart(title, rows, value_of):
    values = [value_of(row) for row in rows]
    top = _nice_top(max(values))
    return {
        "title": title,
        "total": sum(values),
        "top": top,
        "first": rows[0]["label"],
        "last": rows[-1]["label"],
        "bars": [
            {"label": row["label"], "value": value, "height": round(value / top * 100, 1)}
            for row, value in zip(rows, values)
        ],
    }


def activity_charts(days):
    """Three small charts, one measure each, because their sizes are too different to share one scale."""
    rows = daily_activity(days)
    return [
        _chart("New accounts", rows, lambda row: row["accounts"]),
        _chart("New posts", rows, lambda row: row["posts"]),
        _chart("Likes and comments", rows, lambda row: row["likes"] + row["comments"]),
    ]


def active_accounts(start):
    """How many accounts did anything since then: posted, liked, commented, or watched a post or story."""
    active = set()
    for queryset, field, who in (
        (Post.objects.all(), "created_at", "author_id"),
        (Like.objects.all(), "created_at", "user_id"),
        (Comment.objects.all(), "created_at", "author_id"),
        (PostView.objects.all(), "created_at", "user_id"),
        (StoryView.objects.all(), "created_at", "user_id"),
    ):
        active.update(queryset.filter(**{f"{field}__gte": start}).values_list(who, flat=True).distinct())
    return len(active)


def activity_report(days):
    start = _start_of(days[0])
    rows = daily_activity(days)
    totals = {
        name: sum(row[name] for row in rows) for name in ("accounts", "posts", "likes", "comments", "views", "follows")
    }

    posts = Post.objects.filter(created_at__gte=start)
    top_posts = (
        posts.select_related("author")
        .annotate(engagement=F("like_count") + F("comment_count"))
        .filter(engagement__gt=0)
        .order_by("-engagement", "-view_count", "-id")[:TOP_ROWS]
    )
    top_accounts = (
        User.objects.filter(posts__created_at__gte=start)
        .annotate(
            post_total=Count("posts"),
            like_total=Sum("posts__like_count"),
            comment_total=Sum("posts__comment_count"),
        )
        .annotate(engagement=F("like_total") + F("comment_total"))
        .filter(engagement__gt=0)
        .order_by("-engagement", "-id")[:TOP_ROWS]
    )

    return {
        "rows": list(reversed(rows)),
        "totals": totals,
        "active_accounts": active_accounts(start),
        # Likes and comments for every 100 views; nothing to show until there are views
        "per_hundred_views": round((totals["likes"] + totals["comments"]) / totals["views"] * 100, 1)
        if totals["views"]
        else None,
        "top_posts": top_posts,
        "top_accounts": top_accounts,
    }
