"""
Private chats. Only the two people in a conversation can reach it; staff cannot read messages.

GET  /api/chat/                   - your conversations, the latest first, 30 at a time (?page=<n>)
GET  /api/chat/unread/            - how many people wrote something you have not read yet (the Chat tab badge)
POST /api/chat/start/             - opens the chat with someone (JSON: user_id)
PATCH  /api/chat/<id>/            - pins or mutes it for you (JSON: pinned, muted)
DELETE /api/chat/<id>/            - deletes it for you; the other person keeps their copy
POST   /api/chat/<id>/block/      - blocks the other person; DELETE unblocks them
GET  /api/chat/<id>/messages/     - the latest messages; ?before=<id> for older ones, ?after=<id> for newer ones
POST /api/chat/<id>/messages/     - sends a message (JSON: text)
PATCH  /api/chat/<id>/messages/<message id>/ - edits your message, within 5 minutes of sending (JSON: text)
DELETE /api/chat/<id>/messages/<message id>/ - unsends your message for both of you, within 5 minutes
POST /api/chat/<id>/read/         - marks what the other person sent as read
POST /api/chat/<id>/typing/       - says you are typing (JSON: typing, false once you stop)
POST /api/chat/presence/          - says the app is open (JSON: online, false when it closes or signs out)
"""
from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Count, Exists, F, OuterRef, Q, Subquery, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework import status
from rest_framework.generics import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.models import User
from notifications.push import push_message
from posts.serializers import PostAuthorSerializer

from .models import (
    CHANGE_MINUTES,
    MAX_MESSAGE_LENGTH,
    Block,
    ChatPreference,
    Conversation,
    Message,
    block_account,
    blocked_either_way,
    has_blocked,
    why_cannot_message,
)
from .presence import presence, set_presence

CONVERSATIONS_PER_PAGE = 30
MESSAGES_PER_PAGE = 30


def _message(message, me):
    return {
        "id": message.id,
        "text": message.text,
        "created_at": message.created_at,
        "from_me": message.sender_id == me.pk,
        "read": message.read_at is not None,
        "edited": message.edited_at is not None,
    }


def _seen(conversation, me):
    """Your newest message the other person has read, and when: the "Seen" under it, as on Instagram."""
    seen = (
        conversation.messages.filter(sender=me, read_at__isnull=False)
        .order_by("-id")
        .values("id", "read_at")
        .first()
    )
    return {"message_id": seen["id"], "at": seen["read_at"]} if seen else None


def _conversation(conversation, me):
    other = conversation.other_than(me)
    reason = why_cannot_message(me, other)
    status_now = presence(other, hidden=blocked_either_way(me, other))
    return {
        "id": conversation.id,
        "other": PostAuthorSerializer(other).data,
        "can_send": reason is None,
        "blocked_reason": reason,
        "blocked_by_me": has_blocked(me, other),
        "other_typing": conversation.is_typing(other),
        "seen": _seen(conversation, me),
        # The green "Online" under their name, or when they were last in the app
        "other_online": status_now["online"],
        "other_last_seen": status_now["last_seen"],
        # Changes when a message is edited or unsent: the app then loads the latest messages again
        "changed_at": conversation.changed_at,
    }


def _visible_messages(conversation, me):
    """What this person can still see: a chat they deleted starts again after the last message then."""
    preference = ChatPreference.objects.filter(conversation=conversation, user=me).first()
    return conversation.messages.filter(id__gt=preference.cleared_up_to if preference else 0)


def _my_conversation(request, pk):
    queryset = Conversation.of(request.user).select_related("user_low", "user_high")
    return get_object_or_404(queryset, pk=pk)


class ConversationsView(APIView):
    def get(self, request):
        me = request.user
        latest = Message.objects.filter(conversation=OuterRef("pk")).order_by("-id")
        mine = ChatPreference.objects.filter(conversation=OuterRef("pk"), user=me)
        # You cannot block yourself, so a block by you on either person in the chat is on the other one
        my_block = Block.objects.filter(blocker=me).filter(
            Q(blocked=OuterRef("user_low")) | Q(blocked=OuterRef("user_high"))
        )
        their_block = Block.objects.filter(blocked=me).filter(
            Q(blocker=OuterRef("user_low")) | Q(blocker=OuterRef("user_high"))
        )
        conversations = (
            Conversation.of(me)
            .filter(last_message_at__isnull=False)
            .select_related("user_low", "user_high")
            .annotate(
                cleared_up_to=Coalesce(Subquery(mine.values("cleared_up_to")[:1]), Value(0)),
                last_id=Subquery(latest.values("id")[:1]),
            )
            # A deleted chat stays away until someone writes in it again
            .filter(last_id__gt=F("cleared_up_to"))
            .annotate(
                unread=Count(
                    "messages",
                    filter=Q(messages__read_at__isnull=True)
                    & ~Q(messages__sender=me)
                    & Q(messages__id__gt=F("cleared_up_to")),
                ),
                last_text=Subquery(latest.values("text")[:1]),
                last_sender=Subquery(latest.values("sender_id")[:1]),
                last_read_at=Subquery(latest.values("read_at")[:1]),
                pinned_at=Subquery(mine.values("pinned_at")[:1]),
                muted=Coalesce(Subquery(mine.values("muted")[:1]), Value(False)),
                blocked_by_me=Exists(my_block),
                blocked_me=Exists(their_block),
            )
            .order_by(F("pinned_at").desc(nulls_last=True), "-last_message_at", "-id")
        )
        page = Paginator(conversations, CONVERSATIONS_PER_PAGE).get_page(request.query_params.get("page"))
        return Response(
            {
                "results": [
                    {
                        "id": conversation.id,
                        "other": PostAuthorSerializer(conversation.other_than(me)).data,
                        "last_text": conversation.last_text,
                        "last_from_me": conversation.last_sender == me.pk,
                        # Your last message has been read: the list shows "Seen" for it
                        "last_seen": conversation.last_sender == me.pk and conversation.last_read_at is not None,
                        "last_message_at": conversation.last_message_at,
                        "unread": conversation.unread,
                        "pinned": conversation.pinned_at is not None,
                        "muted": conversation.muted,
                        "blocked_by_me": conversation.blocked_by_me,
                        # The green dot on their photo
                        "online": presence(
                            conversation.other_than(me),
                            hidden=conversation.blocked_by_me or conversation.blocked_me,
                        )["online"],
                    }
                    for conversation in page
                ],
                "page": page.number,
                "pages": page.paginator.num_pages,
            }
        )


class UnreadView(APIView):
    """
    How many people wrote to you and you have not read it yet, for the number on the Chat tab.
    Muted chats, deleted chats and people you blocked do not count.
    """

    def get(self, request):
        me = request.user
        mine = ChatPreference.objects.filter(conversation=OuterRef("conversation"), user=me)
        unread = (
            Message.objects.filter(conversation__in=Conversation.of(me), read_at__isnull=True)
            .exclude(sender=me)
            .exclude(sender__in=Block.objects.filter(blocker=me).values("blocked"))
            .annotate(
                cleared_up_to=Coalesce(Subquery(mine.values("cleared_up_to")[:1]), Value(0)),
                muted=Coalesce(Subquery(mine.values("muted")[:1]), Value(False)),
            )
            .filter(id__gt=F("cleared_up_to"), muted=False)
        )
        return Response({"people": unread.values("sender").distinct().count()})


class StartView(APIView):
    def post(self, request):
        try:
            user_id = int(request.data.get("user_id"))
        except (TypeError, ValueError):
            return Response({"user_id": ["Choose someone to message."]}, status=status.HTTP_400_BAD_REQUEST)
        if user_id == request.user.pk:
            return Response({"user_id": ["You cannot message yourself."]}, status=status.HTTP_400_BAD_REQUEST)

        other = get_object_or_404(User, pk=user_id, is_active=True)
        reason = why_cannot_message(request.user, other)
        # Someone you blocked can still be opened: that chat is where you unblock them
        if reason and not has_blocked(request.user, other):
            return Response({"detail": reason}, status=status.HTTP_403_FORBIDDEN)
        return Response(_conversation(Conversation.between(request.user, other), request.user))


class MessagesView(APIView):
    def get(self, request, pk):
        conversation = _my_conversation(request, pk)
        messages = _visible_messages(conversation, request.user)

        after = request.query_params.get("after")
        before = request.query_params.get("before")
        if after and after.isdigit():
            # New messages since the last look, oldest first; there is never a "more" to load here
            found = list(messages.filter(id__gt=int(after)).order_by("id")[:MESSAGES_PER_PAGE * 3])
            has_more = False
        else:
            if before and before.isdigit():
                messages = messages.filter(id__lt=int(before))
            # One extra tells whether there are older messages, without counting them all
            newest_first = list(messages.order_by("-id")[: MESSAGES_PER_PAGE + 1])
            has_more = len(newest_first) > MESSAGES_PER_PAGE
            found = list(reversed(newest_first[:MESSAGES_PER_PAGE]))

        return Response(
            {
                "conversation": _conversation(conversation, request.user),
                "results": [_message(message, request.user) for message in found],
                "has_more": has_more,
            }
        )

    def post(self, request, pk):
        conversation = _my_conversation(request, pk)
        text, problem = _clean_text(request)
        if problem:
            return problem

        other = conversation.other_than(request.user)
        reason = why_cannot_message(request.user, other)
        if reason:
            return Response({"detail": reason}, status=status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            message = Message.objects.create(conversation=conversation, sender=request.user, text=text)
            conversation.last_message_at = message.created_at
            conversation.save(update_fields=["last_message_at"])
            conversation.set_typing(request.user, False)
            push_message(message, other)
        return Response(_message(message, request.user), status=status.HTTP_201_CREATED)


def _clean_text(request):
    """The message text, or the answer to give when it is empty or too long."""
    text = str(request.data.get("text", "")).strip()
    if not text:
        return text, Response({"text": ["Write a message first."]}, status=status.HTTP_400_BAD_REQUEST)
    if len(text) > MAX_MESSAGE_LENGTH:
        return text, Response(
            {"text": [f"A message can be up to {MAX_MESSAGE_LENGTH} characters."]},
            status=status.HTTP_400_BAD_REQUEST,
        )
    return text, None


class MessageView(APIView):
    """Edits or unsends one of your own messages, as on Instagram, but only within CHANGE_MINUTES of sending it."""

    def _mine(self, request, pk, message_id):
        conversation = _my_conversation(request, pk)
        message = get_object_or_404(_visible_messages(conversation, request.user), pk=message_id)
        if not message.can_change(request.user):
            detail = (
                f"You can only change a message in the first {CHANGE_MINUTES} minutes after sending it."
                if message.sender_id == request.user.pk
                else "You can only change your own messages."
            )
            return conversation, None, Response({"detail": detail}, status=status.HTTP_403_FORBIDDEN)
        return conversation, message, None

    def patch(self, request, pk, message_id):
        conversation, message, refused = self._mine(request, pk, message_id)
        if refused:
            return refused
        text, problem = _clean_text(request)
        if problem:
            return problem
        reason = why_cannot_message(request.user, conversation.other_than(request.user))
        if reason:
            return Response({"detail": reason}, status=status.HTTP_403_FORBIDDEN)
        if text != message.text:
            now = timezone.now()
            with transaction.atomic():
                message.text = text
                message.edited_at = now
                message.save(update_fields=["text", "edited_at"])
                Conversation.objects.filter(pk=conversation.pk).update(changed_at=now)
        return Response(_message(message, request.user))

    def delete(self, request, pk, message_id):
        conversation, message, refused = self._mine(request, pk, message_id)
        if refused:
            return refused
        with transaction.atomic():
            message.delete()
            # The chat list sorts by the newest message that is left; with none left the chat leaves the list
            newest = conversation.messages.order_by("-id").first()
            Conversation.objects.filter(pk=conversation.pk).update(
                last_message_at=newest.created_at if newest else None, changed_at=timezone.now()
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class ConversationView(APIView):
    def patch(self, request, pk):
        conversation = _my_conversation(request, pk)
        changes = {}
        for field in ("pinned", "muted"):
            if field in request.data:
                if not isinstance(request.data[field], bool):
                    return Response({field: ["Must be true or false."]}, status=status.HTTP_400_BAD_REQUEST)
                changes[field] = request.data[field]

        preference, _ = ChatPreference.objects.get_or_create(conversation=conversation, user=request.user)
        if "pinned" in changes:
            preference.pinned_at = timezone.now() if changes["pinned"] else None
        if "muted" in changes:
            preference.muted = changes["muted"]
        preference.save(update_fields=["pinned_at", "muted"])
        return Response({"pinned": preference.pinned_at is not None, "muted": preference.muted})

    def delete(self, request, pk):
        conversation = _my_conversation(request, pk)
        newest = conversation.messages.order_by("-id").values_list("id", flat=True).first() or 0
        # The chat starts fresh if it comes back, so its old pin and mute do not come with it
        ChatPreference.objects.update_or_create(
            conversation=conversation,
            user=request.user,
            defaults={"cleared_up_to": newest, "pinned_at": None, "muted": False},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class BlockView(APIView):
    def post(self, request, pk):
        conversation = _my_conversation(request, pk)
        block_account(request.user, conversation.other_than(request.user))
        return Response(_conversation(conversation, request.user))

    def delete(self, request, pk):
        conversation = _my_conversation(request, pk)
        Block.objects.filter(blocker=request.user, blocked=conversation.other_than(request.user)).delete()
        return Response(_conversation(conversation, request.user))


class ReadView(APIView):
    def post(self, request, pk):
        conversation = _my_conversation(request, pk)
        (
            conversation.messages.filter(read_at__isnull=True)
            .exclude(sender=request.user)
            .update(read_at=timezone.now())
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class TypingView(APIView):
    def post(self, request, pk):
        conversation = _my_conversation(request, pk)
        typing = request.data.get("typing", True) is not False
        if typing:
            reason = why_cannot_message(request.user, conversation.other_than(request.user))
            if reason:
                return Response({"detail": reason}, status=status.HTTP_403_FORBIDDEN)
        conversation.set_typing(request.user, typing)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PresenceView(APIView):
    def post(self, request):
        set_presence(request.user, request.data.get("online", True) is not False)
        return Response(status=status.HTTP_204_NO_CONTENT)
