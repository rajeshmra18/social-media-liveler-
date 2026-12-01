"""
The admin section of the phone app. It shows what the web panel shows, by the same rules, and only staff
accounts get an answer (the login token decides, so a suspended account is refused too).

GET  /api/admin/dashboard/            - headline numbers, 14-day charts and the newest accounts
GET  /api/admin/users/                - accounts, 25 at a time (?q=<search>&status=<all|active|suspended|staff>&page=<n>)
GET  /api/admin/users/<id>/           - one account
POST /api/admin/users/<id>/suspend/   - {"action": "suspend"} or {"action": "restore"}
GET  /api/admin/reports/              - activity and engagement (?days=7, 30 or 90)
GET  /api/admin/ads/                  - submitted ads, 25 at a time (?status=<pending|approved|live|rejected>&page=<n>)
POST /api/admin/ads/<id>/status/      - {"status": "approved"} moves an ad on, one step at a time
POST /api/admin/ads/<id>/campaign/    - {"target_views": 500, "run_days": 7} sets its limits (null is no limit)
GET  /api/admin/withdrawals/          - withdrawals, 25 at a time (?status=<pending|paid|rejected>&page=<n>)
POST /api/admin/withdrawals/<id>/status/ - {"status": "paid"} or {"status": "rejected"} (the money goes back)

Payout details are only sent with a withdrawal, because that is where staff need them to pay it.
"""
from django.core.paginator import Paginator
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework import status as http_status
from rest_framework.generics import get_object_or_404

from ads.models import (
    MOST_RUN_DAYS,
    MOST_TARGET_VIEWS,
    NEXT_STATUSES,
    Ad,
    action_label,
    change_status,
    complete_expired_ads,
    finished_reason,
    read_campaign_number,
    set_campaign,
)
from authentication.models import User
from earnings.models import Withdrawal, ads_with_results, review_withdrawal, usd

from .accounts import account_counts, dashboard_tiles, find_accounts, set_suspended, why_not_suspend
from .reports import RANGES, activity_charts, activity_report, last_days

USERS_PER_PAGE = 25
ADS_PER_PAGE = 25


def _role(user):
    if user.is_superuser:
        return "admin"
    return "staff" if user.is_staff else "member"


def _person(user):
    return {
        "id": user.id,
        "name": user.get_full_name() or user.email,
        "email": user.email,
        "phone_number": user.phone_number,
        "profile_photo": user.profile_photo.url if user.profile_photo else None,
        "is_active": user.is_active,
        "role": _role(user),
        "date_joined": user.date_joined,
    }


def _account_detail(actor, account):
    blocked_reason = why_not_suspend(actor, account)
    return {
        **_person(account),
        "bio": account.bio,
        "is_private": account.is_private,
        "counts": [{"label": label, "value": value} for label, value in account_counts(account)],
        "posts": [
            {
                "id": post.id,
                "media_type": post.media_type,
                "media": post.media.url,
                "thumbnail": post.thumbnail.url if post.thumbnail else None,
                "caption": post.caption,
            }
            for post in account.posts.order_by("-created_at", "-id")[:12]
        ],
        "can_change": blocked_reason is None,
        "blocked_reason": blocked_reason,
    }


def _ad(ad):
    return {
        "id": ad.id,
        "title": ad.title,
        "media": ad.media.url,
        "width": ad.width,
        "height": ad.height,
        "thumbnail": ad.thumbnail.url if ad.thumbnail else None,
        "duration": ad.duration,
        "status": ad.status,
        "created_at": ad.created_at,
        "target_views": ad.target_views,
        "run_days": ad.run_days,
        "started_at": ad.started_at,
        "ends_at": ad.ends_at,
        "results": {
            "plays": ad.plays,
            "views": ad.counted,
            "people": ad.people,
            "paid": usd(ad.paid_mills or 0),
        },
        "owner": _person(ad.owner),
        "next_statuses": list(NEXT_STATUSES[ad.status]),
        "actions": [{"status": next_status, "label": action_label(ad.status, next_status)} for next_status in NEXT_STATUSES[ad.status]],
    }


class AdminView(APIView):
    permission_classes = [IsAdminUser]


class DashboardView(AdminView):
    def get(self, request):
        newest = User.objects.order_by("-date_joined", "-id")[:8]
        return Response(
            {
                "tiles": dashboard_tiles(),
                "charts": activity_charts(last_days(14))[:2],
                "newest": [_person(user) for user in newest],
            }
        )


class UsersView(AdminView):
    def get(self, request):
        query = request.query_params.get("q", "").strip()
        status = request.query_params.get("status", "all")
        page = Paginator(find_accounts(query, status), USERS_PER_PAGE).get_page(request.query_params.get("page"))
        return Response(
            {
                "results": [
                    {**_person(user), "post_total": user.post_total, "follower_total": user.follower_total}
                    for user in page
                ],
                "count": page.paginator.count,
                "page": page.number,
                "pages": page.paginator.num_pages,
            }
        )


class UserView(AdminView):
    def get(self, request, pk):
        return Response(_account_detail(request.user, get_object_or_404(User, pk=pk)))


class SuspendView(AdminView):
    def post(self, request, pk):
        account = get_object_or_404(User, pk=pk)
        action = request.data.get("action")
        if action not in ("suspend", "restore"):
            return Response({"action": ["Must be suspend or restore."]}, status=http_status.HTTP_400_BAD_REQUEST)

        reason = why_not_suspend(request.user, account)
        if reason:
            return Response({"detail": reason}, status=http_status.HTTP_403_FORBIDDEN)

        set_suspended(account, action == "suspend")
        return Response(_account_detail(request.user, account))


class AdsView(AdminView):
    def get(self, request):
        complete_expired_ads()
        ads = Ad.objects.select_related("owner")
        counts = {choice: ads.filter(status=choice).count() for choice in Ad.Status.values}
        ads = ads_with_results(ads)
        status = request.query_params.get("status")
        if status in Ad.Status.values:
            ads = ads.filter(status=status)
        page = Paginator(ads, ADS_PER_PAGE).get_page(request.query_params.get("page"))
        return Response(
            {
                "results": [_ad(ad) for ad in page],
                "counts": counts,
                "page": page.number,
                "pages": page.paginator.num_pages,
            }
        )


class AdStatusView(AdminView):
    def post(self, request, pk):
        ad = get_object_or_404(ads_with_results(Ad.objects.select_related("owner")), pk=pk)
        if not change_status(ad, request.data.get("status"), request.user):
            reason = finished_reason(ad) if request.data.get("status") == Ad.Status.LIVE else ""
            return Response({"status": [reason or "That step is not possible for this ad."]}, status=http_status.HTTP_400_BAD_REQUEST)
        return Response(_ad(ad))


class AdCampaignView(AdminView):
    def post(self, request, pk):
        ad = get_object_or_404(ads_with_results(Ad.objects.select_related("owner")), pk=pk)
        errors = {}
        limits = {}
        for field, most, name in (
            ("target_views", MOST_TARGET_VIEWS, "Target views"),
            ("run_days", MOST_RUN_DAYS, "Days to run"),
        ):
            try:
                limits[field] = read_campaign_number(request.data.get(field), most, name)
            except ValueError as error:
                errors[field] = [str(error)]
        if errors:
            return Response(errors, status=http_status.HTTP_400_BAD_REQUEST)
        set_campaign(ad, limits["target_views"], limits["run_days"])
        return Response(_ad(ad))


def _withdrawal(withdrawal):
    return {
        "id": withdrawal.id,
        "amount": withdrawal.amount_usd,
        "payout_details": withdrawal.payout_details,
        "status": withdrawal.status,
        "created_at": withdrawal.created_at,
        "reviewed_at": withdrawal.reviewed_at,
        "user": _person(withdrawal.user),
    }


class WithdrawalsView(AdminView):
    def get(self, request):
        withdrawals = Withdrawal.objects.select_related("user")
        counts = {choice: withdrawals.filter(status=choice).count() for choice in Withdrawal.Status.values}
        status = request.query_params.get("status")
        if status in Withdrawal.Status.values:
            withdrawals = withdrawals.filter(status=status)
        page = Paginator(withdrawals, ADS_PER_PAGE).get_page(request.query_params.get("page"))
        return Response(
            {
                "results": [_withdrawal(withdrawal) for withdrawal in page],
                "counts": counts,
                "page": page.number,
                "pages": page.paginator.num_pages,
            }
        )


class WithdrawalStatusView(AdminView):
    def post(self, request, pk):
        withdrawal = get_object_or_404(Withdrawal.objects.select_related("user"), pk=pk)
        refused = review_withdrawal(withdrawal, request.data.get("status"), request.user)
        if refused:
            return Response({"status": [refused]}, status=http_status.HTTP_400_BAD_REQUEST)
        return Response(_withdrawal(withdrawal))


class ReportsView(AdminView):
    def get(self, request):
        try:
            days = int(request.query_params.get("days", 30))
        except ValueError:
            days = 30
        if days not in RANGES:
            days = 30

        period = last_days(days)
        report = activity_report(period)
        return Response(
            {
                "days": days,
                "ranges": RANGES,
                "totals": report["totals"],
                "active_accounts": report["active_accounts"],
                "per_hundred_views": report["per_hundred_views"],
                "charts": activity_charts(period),
                "rows": report["rows"],
                "top_posts": [
                    {
                        "id": post.id,
                        "author": _person(post.author),
                        "caption": post.caption,
                        "media_type": post.media_type,
                        "like_count": post.like_count,
                        "comment_count": post.comment_count,
                        "view_count": post.view_count,
                        "created_at": post.created_at,
                    }
                    for post in report["top_posts"]
                ],
                "top_accounts": [
                    {
                        **_person(account),
                        "post_total": account.post_total,
                        "like_total": account.like_total,
                        "comment_total": account.comment_total,
                    }
                    for account in report["top_accounts"]
                ],
            }
        )
