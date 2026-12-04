"""
Online status in chats, as on Instagram: a green dot while someone has the app open, and "last seen" after.

The app tells the server every 30 seconds while it is open, and once when it goes to the background or signs
out. A phone that stops talking without saying goodbye (switched off, app killed, no signal) counts as gone after
ONLINE_SECONDS. Only people you have a chat with see it, and never across a block, either way.
"""
from datetime import timedelta

from django.utils import timezone

from authentication.models import User

# A little more than two of the app's 30-second signals, so one lost signal does not flicker the dot
ONLINE_SECONDS = 70


def set_presence(user, app_open):
    User.objects.filter(pk=user.pk).update(app_open=app_open, last_seen_at=timezone.now())


def is_online(user):
    seen = user.last_seen_at
    return user.app_open and seen is not None and timezone.now() - seen < timedelta(seconds=ONLINE_SECONDS)


def presence(other, hidden=False):
    """{online, last_seen} of the other person in a chat; nothing when hidden by a block or the account is closed."""
    if hidden or not other.is_active:
        return {"online": False, "last_seen": None}
    return {"online": is_online(other), "last_seen": other.last_seen_at}
