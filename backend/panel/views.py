"""
The admin panel: a protected website at /panel/ for the team that runs Liveler. Pages are made on the
server, so it needs no separate hosting. Only accounts marked as staff can sign in.

Any staff account may suspend ordinary accounts. Only a superuser may suspend a staff account, and nobody
may suspend themself. Payout details are never shown here.
"""
from functools import wraps

from django.contrib import messages
from django.contrib.auth import authenticate, login, logout
from django.core.paginator import Paginator
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import dateformat, timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.debug import sensitive_post_parameters
from django.views.decorators.http import require_POST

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
from authentication import login_lock
from authentication.models import User
from earnings.models import Withdrawal, ads_with_results, review_withdrawal, usd

from .accounts import account_counts, dashboard_tiles, find_accounts, set_suspended, why_not_suspend
from .reports import RANGES, activity_charts, activity_report, last_days

USERS_PER_PAGE = 25
ADS_PER_PAGE = 25
# A panel sign-in ends after this long, even if the browser stays open
SESSION_SECONDS = 8 * 60 * 60


def is_panel_user(user):
    return user.is_authenticated and user.is_active and user.is_staff


def staff_required(view):
    """Sends anyone who is not signed in as staff to the panel's sign-in page."""

    @wraps(view)
    @never_cache
    def checked(request, *args, **kwargs):
        if not is_panel_user(request.user):
            logout(request)
            return redirect("panel:login")
        return view(request, *args, **kwargs)

    return checked


@never_cache
@sensitive_post_parameters("password")
def login_view(request):
    if is_panel_user(request.user):
        return redirect("panel:dashboard")

    if request.method != "POST":
        return render(request, "panel/login.html")

    email = request.POST.get("email", "").strip().lower()
    password = request.POST.get("password", "")
    # Five wrong passwords lock this email from this address for 15 minutes
    if login_lock.is_locked("panel", request, email):
        error = login_lock.LOCKED_MESSAGE
        return render(request, "panel/login.html", {"error": error, "email": email}, status=429)

    # Emails are matched without regard to capitals, as in the app's own sign-in
    account = User.objects.filter(email__iexact=email).first()
    user = authenticate(request, username=account.email if account else email, password=password)

    if user is None or not is_panel_user(user):
        login_lock.record_failure("panel", request, email)
        # The same answer for a wrong password and for an account that is not staff
        error = "That email and password do not match a staff account."
        return render(request, "panel/login.html", {"error": error, "email": email}, status=400)

    login_lock.clear("panel", request, email)
    login(request, user)
    request.session.set_expiry(SESSION_SECONDS)
    return redirect("panel:dashboard")


@require_POST
def logout_view(request):
    logout(request)
    return redirect("panel:login")


# Each dashboard tile's icon, and the page it opens
TILE_LOOKS = {
    "Accounts": ("users", ("panel:users", "")),
    "Active this week": ("pulse", ("panel:reports", "")),
    "Posts": ("image", ("panel:reports", "")),
    "Live stories": ("clock", None),
    "Suspended": ("ban", ("panel:users", "?status=suspended")),
}


@staff_required
def dashboard(request):
    # Ads to review has its own place at the top of this page. The app's admin section still gets it as a tile.
    tiles = [tile for tile in dashboard_tiles() if tile["label"] != "Ads to review"]
    for tile in tiles:
        icon, link = TILE_LOOKS[tile["label"]]
        tile["icon"] = icon
        tile["href"] = link and reverse(link[0]) + link[1]
    context = {
        "section": "dashboard",
        "tiles": tiles,
        "charts": activity_charts(last_days(14))[:2],
        "newest": User.objects.order_by("-date_joined", "-id")[:8],
    }
    return render(request, "panel/dashboard.html", context)


@staff_required
def users(request):
    query = request.GET.get("q", "").strip()
    status = request.GET.get("status", "all")

    if status not in ("active", "suspended", "staff"):
        status = "all"
    accounts = find_accounts(query, status)
    page = Paginator(accounts, USERS_PER_PAGE).get_page(request.GET.get("page"))
    context = {"section": "users", "page": page, "query": query, "status": status}
    return render(request, "panel/users.html", context)


@staff_required
def user_detail(request, pk):
    account = get_object_or_404(User, pk=pk)
    context = {
        "section": "users",
        "account": account,
        "counts": account_counts(account),
        "posts": account.posts.order_by("-created_at", "-id")[:12],
        "blocked_reason": why_not_suspend(request.user, account),
    }
    return render(request, "panel/user_detail.html", context)


@staff_required
@require_POST
def change_suspended(request, pk):
    account = get_object_or_404(User, pk=pk)
    reason = why_not_suspend(request.user, account)
    if reason:
        messages.error(request, reason)
        return redirect("panel:user", pk=account.pk)

    suspend = request.POST.get("action") == "suspend"
    set_suspended(account, suspend)
    if suspend:
        messages.success(request, "Account suspended. They are signed out and cannot sign in.")
    else:
        messages.success(request, "Account restored. They can sign in again.")
    return redirect("panel:user", pk=account.pk)


def _end_note(ad):
    if ad.ends_at and ad.ends_at <= timezone.now():
        return f"Ended {dateformat.format(ad.ends_at, 'j M Y')}"
    if ad.status == Ad.Status.COMPLETED:
        return "Finished"
    if ad.ends_at:
        return f"Ends {dateformat.format(ad.ends_at, 'j M Y')}"
    if ad.run_days:
        return f"Runs {ad.run_days} day{'s' if ad.run_days != 1 else ''} once live"
    return "No end date"


@staff_required
def ads(request):
    status = request.GET.get("status", Ad.Status.PENDING)
    if status not in Ad.Status.values:
        status = Ad.Status.PENDING

    complete_expired_ads()
    all_ads = Ad.objects.select_related("owner")
    page = Paginator(ads_with_results(all_ads.filter(status=status)), ADS_PER_PAGE).get_page(request.GET.get("page"))
    page.object_list = [
        {
            "ad": ad,
            "paid": usd(ad.paid_mills or 0),
            "end_note": _end_note(ad),
            "percent": min(100, ad.counted * 100 // ad.target_views) if ad.target_views else 0,
            "actions": [(next_status, action_label(ad.status, next_status)) for next_status in NEXT_STATUSES[ad.status]],
        }
        for ad in page.object_list
    ]
    context = {
        "section": "ads",
        "status": status,
        "page": page,
        "filters": [(value, label, all_ads.filter(status=value).count()) for value, label in Ad.Status.choices],
    }
    return render(request, "panel/ads.html", context)


@staff_required
@require_POST
def ad_status(request, pk):
    ad = get_object_or_404(Ad, pk=pk)
    back_to = request.POST.get("from", ad.status)
    if change_status(ad, request.POST.get("status"), request.user):
        messages.success(request, f"Ad is now {ad.get_status_display().lower()}.")
    else:
        reason = finished_reason(ad) if request.POST.get("status") == Ad.Status.LIVE else ""
        messages.error(request, reason or "That step is not possible for this ad.")
    if back_to not in Ad.Status.values:
        back_to = ad.status
    return redirect(f"{reverse('panel:ads')}?status={back_to}")


@staff_required
@require_POST
def ad_campaign(request, pk):
    ad = get_object_or_404(Ad, pk=pk)
    back_to = request.POST.get("from", ad.status)
    try:
        target_views = read_campaign_number(request.POST.get("target_views"), MOST_TARGET_VIEWS, "Target views")
        run_days = read_campaign_number(request.POST.get("run_days"), MOST_RUN_DAYS, "Days to run")
    except ValueError as error:
        messages.error(request, str(error))
    else:
        set_campaign(ad, target_views, run_days)
        messages.success(request, "Campaign saved.")
    if back_to not in Ad.Status.values:
        back_to = ad.status
    return redirect(f"{reverse('panel:ads')}?status={back_to}")


@staff_required
def withdrawals(request):
    status = request.GET.get("status", Withdrawal.Status.PENDING)
    if status not in Withdrawal.Status.values:
        status = Withdrawal.Status.PENDING

    everything = Withdrawal.objects.select_related("user")
    context = {
        "section": "withdrawals",
        "status": status,
        "page": Paginator(everything.filter(status=status), ADS_PER_PAGE).get_page(request.GET.get("page")),
        "filters": [(value, label, everything.filter(status=value).count()) for value, label in Withdrawal.Status.choices],
    }
    return render(request, "panel/withdrawals.html", context)


@staff_required
@require_POST
def withdrawal_status(request, pk):
    withdrawal = get_object_or_404(Withdrawal, pk=pk)
    refused = review_withdrawal(withdrawal, request.POST.get("status"), request.user)
    if refused:
        messages.error(request, refused)
    else:
        messages.success(request, f"Withdrawal is now {withdrawal.get_status_display().lower()}.")
    return redirect(f"{reverse('panel:withdrawals')}?status=pending")


@staff_required
def reports(request):
    try:
        days = int(request.GET.get("days", 30))
    except ValueError:
        days = 30
    if days not in RANGES:
        days = 30

    period = last_days(days)
    context = {
        "section": "reports",
        "days": days,
        "ranges": RANGES,
        "report": activity_report(period),
        "charts": activity_charts(period),
    }
    return render(request, "panel/reports.html", context)
