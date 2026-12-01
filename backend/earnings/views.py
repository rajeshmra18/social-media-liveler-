"""
Your earnings from watching ads.

GET  /api/earnings/           - your balance, today's earnings and whether you can withdraw
GET  /api/earnings/history/   - what changed your balance, newest first, 30 at a time (?cursor= for more)
POST /api/earnings/withdraw/  - asks to be paid; the admin team pays it and marks it
"""
from urllib.parse import parse_qs, urlparse

from rest_framework import generics, status
from rest_framework.pagination import CursorPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    MAX_PAID_VIEWS_PER_DAY,
    REWARD_MILLS_PER_VIEW,
    UNLOCK_AT_MILLS,
    WATCH_SECONDS,
    WITHDRAW_AT_MILLS,
    Entry,
    Withdrawal,
    WithdrawalRefused,
    balance_of,
    earned_today,
    request_withdrawal,
    usd,
    withdrawable_mills,
)


def summary(user):
    pending = Withdrawal.objects.filter(user=user, status=Withdrawal.Status.PENDING).first()
    return {
        "balance": usd(balance_of(user)),
        "today": usd(earned_today(user)),
        "withdrawable": usd(withdrawable_mills(user)),
        "pending_withdrawal": usd(pending.amount_mills) if pending else None,
        "has_payout_details": bool(user.payout_details.strip()),
        "rules": {
            "per_view": usd(REWARD_MILLS_PER_VIEW),
            "withdraw_at": usd(WITHDRAW_AT_MILLS),
            "unlock_at": usd(UNLOCK_AT_MILLS),
            "watch_seconds": WATCH_SECONDS,
            "max_paid_views_per_day": MAX_PAID_VIEWS_PER_DAY,
        },
    }


class SummaryView(APIView):
    def get(self, request):
        return Response(summary(request.user))


class EntryPagination(CursorPagination):
    page_size = 30
    ordering = ("-created_at", "-id")

    def get_paginated_response(self, data):
        link = self.get_next_link()
        cursor = parse_qs(urlparse(link).query).get("cursor", [None])[0] if link else None
        return Response({"results": data, "next_cursor": cursor})


class HistoryView(generics.ListAPIView):
    pagination_class = EntryPagination

    def get_queryset(self):
        return Entry.objects.filter(user=self.request.user).select_related("ad_view", "withdrawal")

    def list(self, request, *args, **kwargs):
        rows = [
            {
                "id": entry.id,
                "kind": entry.kind,
                "amount": usd(entry.amount_mills),
                "ad_title": entry.ad_view.ad_title if entry.ad_view else None,
                "status": entry.withdrawal.status if entry.withdrawal else None,
                "created_at": entry.created_at,
            }
            for entry in self.paginate_queryset(self.get_queryset())
        ]
        return self.get_paginated_response(rows)


class WithdrawView(APIView):
    def post(self, request):
        try:
            request_withdrawal(request.user)
        except WithdrawalRefused as refused:
            return Response({"detail": str(refused)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(summary(request.user), status=status.HTTP_201_CREATED)
