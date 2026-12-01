"""
Closing an account for good, from the app (Apple and Google require apps with sign-up to offer this).

What goes: personal details (name, email, phone, birth date, bio, photo, payout details), posts, stories,
comments, likes, follows both ways, chats, blocks and notifications, and every login.
What stays, tied to the closed account with no personal details left: earnings, ad views and withdrawals,
as the proposal asks for audit records of reward events and withdrawals. Earnings not yet paid are lost.
Ads the account sent in: those never shown go; those that ran keep their results for the campaign
records, and a live one stops at once.
The email and phone number are free to register again afterwards.
"""
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.authtoken.models import Token

from ads.models import Ad
from chat.models import Block, ChatPreference, Conversation
from earnings.models import Withdrawal
from notifications.models import Notification
from posts.models import Comment, DailyLikes, Like, Post, Story, StoryView

from .models import Follow, PasswordResetCode


def why_not_delete(user):
    """The reason this account cannot be closed from the app, or None when it can."""
    if user.is_staff or user.is_superuser:
        return "Staff accounts are closed by an administrator, not from the app."
    if Withdrawal.objects.filter(user=user, status=Withdrawal.Status.PENDING).exists():
        return "You have a withdrawal waiting to be paid. You can delete your account once it is paid or rejected."
    return None


def delete_account(user):
    with transaction.atomic():
        # One at a time, so each post's and story's files go too and the counts on others' posts follow
        for item in [*Post.objects.filter(author=user), *Story.objects.filter(author=user)]:
            item.delete()
        Comment.objects.filter(author=user).delete()
        Like.objects.filter(user=user).delete()
        DailyLikes.objects.filter(user=user).delete()
        StoryView.objects.filter(user=user).delete()
        Follow.objects.filter(Q(follower=user) | Q(following=user)).delete()
        Notification.objects.filter(Q(recipient=user) | Q(actor=user)).delete()
        Conversation.objects.filter(Q(user_low=user) | Q(user_high=user)).delete()
        ChatPreference.objects.filter(user=user).delete()
        Block.objects.filter(Q(blocker=user) | Q(blocked=user)).delete()
        PasswordResetCode.objects.filter(user=user).delete()
        Token.objects.filter(user=user).delete()

        for ad in Ad.objects.filter(owner=user):
            if ad.status in (Ad.Status.PENDING, Ad.Status.APPROVED, Ad.Status.REJECTED):
                ad.delete()
            elif ad.status == Ad.Status.LIVE:
                ad.status = Ad.Status.COMPLETED
                ad.save(update_fields=["status"])

        if user.profile_photo:
            user.profile_photo.delete(save=False)
        user.first_name = "Deleted"
        user.last_name = "account"
        user.email = f"deleted-{user.pk}@deleted.invalid"
        user.country_code = ""
        user.phone_number = None
        user.date_of_birth = None
        user.gender = ""
        user.bio = ""
        user.payout_details = ""
        user.is_private = False
        user.is_active = False
        user.set_unusable_password()
        user.deleted_at = timezone.now()
        user.save()
