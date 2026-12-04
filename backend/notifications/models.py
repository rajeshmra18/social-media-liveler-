from django.conf import settings
from django.db import models
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from authentication.models import Follow
from posts.models import Comment, Like, Post

from .push import push_notification


class Notification(models.Model):
    """
    A like, comment, follow or follow request for the Notifications screen. Made by the signals below, so
    every way of liking or following counts, and taking one back removes its notification too.
    """

    class Kind(models.TextChoices):
        LIKE = "like", "Like"
        COMMENT = "comment", "Comment"
        FOLLOW = "follow", "Follow"
        FOLLOW_REQUEST = "follow_request", "Follow request"

    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    kind = models.CharField(max_length=20, choices=Kind.choices)
    post = models.ForeignKey(Post, on_delete=models.CASCADE, null=True, blank=True, related_name="+")
    comment = models.ForeignKey(Comment, on_delete=models.CASCADE, null=True, blank=True, related_name="+")
    read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["recipient", "-created_at", "-id"], name="notification_list")]

    def __str__(self):
        return f"{self.kind} from {self.actor_id} to {self.recipient_id}"


@receiver(post_save, sender=Like)
def like_added(sender, instance, created, **kwargs):
    # Liking your own post tells nobody anything
    if created and instance.user_id != instance.post.author_id:
        push_notification(
            Notification.objects.create(
                recipient_id=instance.post.author_id,
                actor_id=instance.user_id,
                kind=Notification.Kind.LIKE,
                post_id=instance.post_id,
            )
        )


@receiver(post_delete, sender=Like)
def like_removed(sender, instance, **kwargs):
    Notification.objects.filter(
        actor_id=instance.user_id, post_id=instance.post_id, kind=Notification.Kind.LIKE
    ).delete()


@receiver(post_save, sender=Comment)
def comment_added(sender, instance, created, **kwargs):
    # A deleted comment takes its notification with it (the foreign key above)
    if created and instance.author_id != instance.post.author_id:
        push_notification(
            Notification.objects.create(
                recipient_id=instance.post.author_id,
                actor_id=instance.author_id,
                kind=Notification.Kind.COMMENT,
                post_id=instance.post_id,
                comment=instance,
            )
        )


@receiver(post_save, sender=Follow)
def follow_saved(sender, instance, created, **kwargs):
    accepted = instance.status == Follow.Status.ACCEPTED
    if created:
        push_notification(
            Notification.objects.create(
                recipient_id=instance.following_id,
                actor_id=instance.follower_id,
                kind=Notification.Kind.FOLLOW if accepted else Notification.Kind.FOLLOW_REQUEST,
            )
        )
    elif accepted:
        # A request that was accepted now reads as a follow
        Notification.objects.filter(
            recipient_id=instance.following_id, actor_id=instance.follower_id, kind=Notification.Kind.FOLLOW_REQUEST
        ).update(kind=Notification.Kind.FOLLOW)


@receiver(post_delete, sender=Follow)
def follow_removed(sender, instance, **kwargs):
    Notification.objects.filter(
        recipient_id=instance.following_id,
        actor_id=instance.follower_id,
        kind__in=[Notification.Kind.FOLLOW, Notification.Kind.FOLLOW_REQUEST],
    ).delete()
