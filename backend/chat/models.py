from datetime import timedelta

from django.conf import settings
from django.db import models, transaction
from django.db.models import F, Q
from django.utils import timezone

from authentication.models import Follow

MAX_MESSAGE_LENGTH = 2000
# Someone counts as typing for this long after the app last said so, so a closed app cannot leave it on
TYPING_SECONDS = 4
# Your own message can be edited or unsent for this long after sending it
CHANGE_MINUTES = 5


class Conversation(models.Model):
    """A private chat between two accounts. The lower id always comes first, so a pair has only one."""

    user_low = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    user_high = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    # Empty until the first message, and the chat list hides it until then
    last_message_at = models.DateTimeField(null=True, blank=True)
    low_typing_at = models.DateTimeField(null=True, blank=True)
    high_typing_at = models.DateTimeField(null=True, blank=True)
    # Last time a message here was edited or unsent, so an open chat knows to load its messages again
    changed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user_low", "user_high"], name="one_conversation_per_pair"),
            models.CheckConstraint(condition=Q(user_low__lt=F("user_high")), name="conversation_ids_in_order"),
        ]
        indexes = [
            models.Index(fields=["user_low", "-last_message_at"], name="conversation_low_idx"),
            models.Index(fields=["user_high", "-last_message_at"], name="conversation_high_idx"),
        ]

    def __str__(self):
        return f"Conversation {self.pk}"

    @classmethod
    def between(cls, first, second):
        low, high = sorted((first, second), key=lambda user: user.pk)
        return cls.objects.get_or_create(user_low=low, user_high=high)[0]

    @classmethod
    def of(cls, user):
        return cls.objects.filter(Q(user_low=user) | Q(user_high=user))

    def other_than(self, user):
        return self.user_high if self.user_low_id == user.pk else self.user_low

    def set_typing(self, user, typing=True):
        field = "low_typing_at" if self.user_low_id == user.pk else "high_typing_at"
        Conversation.objects.filter(pk=self.pk).update(**{field: timezone.now() if typing else None})

    def is_typing(self, user):
        typing_at = self.low_typing_at if self.user_low_id == user.pk else self.high_typing_at
        return typing_at is not None and timezone.now() - typing_at < timedelta(seconds=TYPING_SECONDS)


class Message(models.Model):
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    text = models.CharField(max_length=MAX_MESSAGE_LENGTH)
    created_at = models.DateTimeField(auto_now_add=True)
    # Empty until the other person has opened the chat
    read_at = models.DateTimeField(null=True, blank=True)
    # Set when the sender changed the text; the app shows "Edited"
    edited_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["id"]
        indexes = [
            models.Index(fields=["conversation", "id"], name="message_conversation_idx"),
            models.Index(fields=["conversation", "read_at"], name="message_unread_idx"),
        ]

    def __str__(self):
        return f"Message {self.pk} in {self.conversation_id}"

    def can_change(self, user):
        """Only the sender, and only within CHANGE_MINUTES of sending, may edit or unsend it."""
        return self.sender_id == user.pk and timezone.now() - self.created_at < timedelta(minutes=CHANGE_MINUTES)


class ChatPreference(models.Model):
    """How one person has set up one chat. It is theirs alone: the other person never sees or feels it."""

    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="preferences")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    pinned_at = models.DateTimeField(null=True, blank=True)
    muted = models.BooleanField(default=False)
    # Deleting a chat hides what was said up to this message from this person; the other person keeps it
    cleared_up_to = models.PositiveBigIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["conversation", "user"], name="one_chat_preference_per_person"),
        ]

    def __str__(self):
        return f"Preference of {self.user_id} in {self.conversation_id}"


class Block(models.Model):
    """
    Hides two accounts from each other across the app, whichever of them chose it: no messages, posts, stories,
    comments or follows between them. The one who blocked can still find the other, to unblock them.
    """

    blocker = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    blocked = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["blocker", "blocked"], name="one_block_per_pair"),
            models.CheckConstraint(condition=~Q(blocker=F("blocked")), name="no_blocking_yourself"),
        ]

    def __str__(self):
        return f"{self.blocker_id} blocked {self.blocked_id}"


def has_blocked(blocker, blocked):
    return Block.objects.filter(blocker=blocker, blocked=blocked).exists()


def blocked_either_way(user, other):
    return Block.objects.filter(Q(blocker=user, blocked=other) | Q(blocker=other, blocked=user)).exists()


def hidden_from(account, viewer):
    """True when this account blocked the viewer. Someone the viewer blocked too stays in reach, to unblock them."""
    return has_blocked(account, viewer) and not has_blocked(viewer, account)


def without_blocked(queryset, user, field):
    """Leaves out rows whose field is an account on either side of a block with this person."""
    return queryset.exclude(**{f"{field}__in": Block.objects.filter(blocker=user).values("blocked")}).exclude(
        **{f"{field}__in": Block.objects.filter(blocked=user).values("blocker")}
    )


def block_account(blocker, blocked):
    """Blocks the account and ends any follow or follow request between the two. Unblocking does not bring them back."""
    with transaction.atomic():
        Block.objects.get_or_create(blocker=blocker, blocked=blocked)
        Follow.objects.filter(
            Q(follower=blocker, following=blocked) | Q(follower=blocked, following=blocker)
        ).delete()


def why_cannot_message(sender, other):
    """
    The reason this person may not message that account, or None when they may. Anyone can message a public
    account. A private account hears only from its followers, and from people it has already written to.
    Someone who was blocked is told only that the account is not available.
    """
    if not other.is_active or has_blocked(other, sender):
        return "This account is not available."
    if has_blocked(sender, other):
        return "You blocked this account. Unblock it to send a message."
    if not other.is_private:
        return None
    if Follow.objects.filter(follower=sender, following=other, status=Follow.Status.ACCEPTED).exists():
        return None
    low, high = sorted((sender.pk, other.pk))
    if Message.objects.filter(conversation__user_low_id=low, conversation__user_high_id=high, sender=other).exists():
        return None
    return "This account is private. Follow it to send a message."
