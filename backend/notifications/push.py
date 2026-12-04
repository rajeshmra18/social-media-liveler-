"""
Push notifications to phones, sent through OneSignal (which delivers through Firebase on Android).

The app signs in to OneSignal with the account id, so a push goes to an account, not to a phone: it reaches every
phone that account is signed in on, and none once it signs out. Nothing is sent until ONESIGNAL_APP_ID and
ONESIGNAL_REST_API_KEY are set in .env. Pushes leave in the background after the change is saved, and one that
fails is only logged: the like or message itself still counts.
"""
import json
import logging
import threading
import urllib.error
import urllib.request

from django.conf import settings
from django.db import transaction

logger = logging.getLogger(__name__)

API_URL = "https://api.onesignal.com/notifications"
TIMEOUT_SECONDS = 10
# Longer text is cut; the whole message is in the app
MAX_BODY_LENGTH = 180


def external_id(user):
    """
    The name an account has in OneSignal; the app signs in with the same (app/services/push.native.ts).
    Not the bare id: OneSignal refuses "0", "1" and "-1" as names, so account 1 could never be reached.
    """
    return f"liveler-{user.pk}"


def push_enabled():
    return bool(settings.ONESIGNAL_APP_ID and settings.ONESIGNAL_REST_API_KEY)


def display_name(user):
    # Never the email address: a push shows on the lock screen
    return f"{user.first_name} {user.last_name}".strip() or "Someone"


def _shorten(text):
    text = " ".join(text.split())
    return text if len(text) <= MAX_BODY_LENGTH else text[: MAX_BODY_LENGTH - 1].rstrip() + "…"


def send_push(recipient, body, data, title=None, group=None):
    """Sends one push to every phone this account is signed in on, once the current change is saved."""
    if not push_enabled() or not recipient.is_active:
        return
    payload = {
        "app_id": settings.ONESIGNAL_APP_ID,
        "target_channel": "push",
        "include_aliases": {"external_id": [external_id(recipient)]},
        "contents": {"en": _shorten(body)},
        # The app reads this when the push is tapped, to open the right screen
        "data": data,
    }
    if title:
        payload["headings"] = {"en": title}
    if group:
        # Pushes of one chat stack together on the phone
        payload["android_group"] = group
        payload["thread_id"] = group
    transaction.on_commit(lambda: _start(payload))


def _start(payload):
    threading.Thread(target=_post, args=(payload,), daemon=True).start()


def _post(payload):
    request = urllib.request.Request(
        API_URL,
        data=json.dumps(payload).encode(),
        headers={
            "Authorization": f"Key {settings.ONESIGNAL_REST_API_KEY}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            answer = json.loads(response.read() or b"{}")
    except urllib.error.HTTPError as error:
        logger.warning("Push not sent: OneSignal answered %s %s", error.code, error.read()[:300])
        return
    except (OSError, ValueError) as error:
        logger.warning("Push not sent: %s", error)
        return
    # No id means nobody received it, usually because that account is not signed in on any phone
    if answer.get("errors"):
        logger.info("Push not delivered: %s", answer["errors"])


def push_message(message, recipient):
    """A chat message, unless the person muted this chat."""
    from chat.models import ChatPreference

    if ChatPreference.objects.filter(conversation_id=message.conversation_id, user=recipient, muted=True).exists():
        return
    sender = message.sender
    body = message.text if settings.PUSH_MESSAGE_TEXT else "Sent you a message."
    send_push(
        recipient,
        body,
        data={
            "kind": "message",
            "conversation_id": message.conversation_id,
            "name": display_name(sender),
        },
        title=display_name(sender),
        group=f"chat-{message.conversation_id}",
    )


def push_notification(notification):
    """A like, comment, follow or follow request, as on the Notifications screen."""
    from chat.models import blocked_either_way

    actor, recipient = notification.actor, notification.recipient
    if blocked_either_way(actor, recipient):
        return
    name = display_name(actor)
    kind = notification.kind
    if kind == "like":
        body = f"{name} liked your post."
    elif kind == "comment":
        body = f"{name} commented: {notification.comment.text}"
    elif kind == "follow":
        body = f"{name} started following you."
    elif kind == "follow_request":
        body = f"{name} asked to follow you."
    else:
        return
    send_push(recipient, body, data={"kind": kind, "user_id": actor.pk, "post_id": notification.post_id})
