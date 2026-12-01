import os
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.db.models import Exists, F, OuterRef, Prefetch, Q, Value
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver
from django.utils import timezone


def post_media_path(instance, filename):
    """Each upload gets a random name, so nobody can guess another post's file address."""
    extension = os.path.splitext(filename)[1].lower()
    return f"posts/{instance.author_id}/{uuid.uuid4().hex}{extension}"


class Post(models.Model):
    class MediaType(models.TextChoices):
        IMAGE = "image", "Image"
        VIDEO = "video", "Video"

    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="posts")
    media = models.FileField(upload_to=post_media_path)
    media_type = models.CharField(max_length=5, choices=MediaType.choices)
    # Size of the photo or video in pixels, so the app can reserve the right space
    width = models.PositiveIntegerField(null=True, blank=True)
    height = models.PositiveIntegerField(null=True, blank=True)
    # A small picture of the post, for the profile grid and while the real one loads
    thumbnail = models.ImageField(upload_to=post_media_path, blank=True)
    # The cover picture of a video, shown before it plays
    poster = models.ImageField(upload_to=post_media_path, blank=True)
    # Length of a video in seconds
    duration = models.FloatField(null=True, blank=True)
    caption = models.CharField(max_length=2200, blank=True)
    # Where it was taken, typed by the author
    location = models.CharField(max_length=100, blank=True)
    # Accounts the author tagged in the post
    tagged_people = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="tagged_in_posts")
    # Kept on the post (changed together with each like and comment), so the feed never has to count
    like_count = models.PositiveIntegerField(default=0)
    comment_count = models.PositiveIntegerField(default=0)
    # People who have seen the post (each account once, the author not counted)
    view_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            # The home feed: newest first
            models.Index(fields=["-created_at", "-id"], name="post_feed_idx"),
            # One person's posts (profile page): newest first
            models.Index(fields=["author", "-created_at"], name="post_author_idx"),
        ]

    def __str__(self):
        return f"Post {self.pk} by {self.author_id}"


class Like(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="likes")
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="likes")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "post"], name="one_like_per_post")]

    def __str__(self):
        return f"Like by {self.user_id} on post {self.post_id}"


class PostView(models.Model):
    """Someone saw a post. Each account counts once per post."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="post_views")
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="views")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "post"], name="one_view_per_post")]

    def __str__(self):
        return f"View by {self.user_id} of post {self.post_id}"


class DailyLikes(models.Model):
    """
    How many likes someone has given on one UTC day. Taking a like back does not give it back,
    so the limit cannot be got around by liking and unliking.
    """

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="daily_likes")
    day = models.DateField()
    used = models.PositiveSmallIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "day"], name="one_like_tally_per_day")]

    def __str__(self):
        return f"{self.used} likes by {self.user_id} on {self.day}"


class Comment(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="comments")
    text = models.CharField(max_length=500)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["post", "created_at"], name="comment_post_idx")]

    def __str__(self):
        return f"Comment {self.pk} on post {self.post_id}"


def visible_posts(user):
    """
    The posts this person may see: everything from public accounts, their own posts, and the posts of
    private accounts they follow, but never those of someone on either side of a block with them.
    Worked out inside the same query, so it costs no extra trip.
    """
    from authentication.models import Follow
    from chat.models import without_blocked

    posts = Post.objects.all()
    if user is None or not user.is_authenticated:
        return posts.filter(author__is_private=False)
    follows = Follow.objects.filter(follower=user, following=OuterRef("author"), status=Follow.Status.ACCEPTED)
    return without_blocked(posts, user, "author").alias(viewer_follows=Exists(follows)).filter(
        Q(author__is_private=False) | Q(author=user) | Q(viewer_follows=True)
    )


def posts_for(user):
    """
    Posts as the app shows them to this person: only the ones they may see (see visible_posts), with
    their authors and tagged people loaded, and whether this person has liked each one (worked out in
    the same query). Tags of someone on either side of a block with this person are left out.
    """
    from authentication.models import User
    from chat.models import without_blocked

    posts = visible_posts(user).select_related("author")
    if user is None or not user.is_authenticated:
        return posts.prefetch_related("tagged_people").annotate(viewer_liked=Value(False))
    tagged = without_blocked(User.objects.all(), user, "pk")
    return posts.prefetch_related(Prefetch("tagged_people", queryset=tagged)).annotate(
        viewer_liked=Exists(Like.objects.filter(post=OuterRef("pk"), user=user))
    )


def _change_count(post_id, field, step):
    posts = Post.objects.filter(pk=post_id)
    if step < 0:
        posts = posts.filter(**{f"{field}__gt": 0})
    posts.update(**{field: F(field) + step})


# The counts on a post follow every like and comment made or removed, also when they go because
# an account was deleted
@receiver(post_save, sender=Like)
def like_added(sender, instance, created, **kwargs):
    if created:
        _change_count(instance.post_id, "like_count", 1)


@receiver(post_delete, sender=Like)
def like_removed(sender, instance, **kwargs):
    _change_count(instance.post_id, "like_count", -1)


@receiver(post_save, sender=PostView)
def view_added(sender, instance, created, **kwargs):
    if created:
        _change_count(instance.post_id, "view_count", 1)


@receiver(post_delete, sender=PostView)
def view_removed(sender, instance, **kwargs):
    _change_count(instance.post_id, "view_count", -1)


@receiver(post_save, sender=Comment)
def comment_added(sender, instance, created, **kwargs):
    if created:
        _change_count(instance.post_id, "comment_count", 1)


@receiver(post_delete, sender=Comment)
def comment_removed(sender, instance, **kwargs):
    _change_count(instance.post_id, "comment_count", -1)


@receiver(post_delete, sender=Post)
def delete_media_file(sender, instance, **kwargs):
    """Whenever a post goes (deleted by its author, or with its author's account), its files go too."""
    for field in (instance.media, instance.thumbnail, instance.poster):
        if field:
            field.delete(save=False)


# ---------------------------------------------------------------------------
# Stories: photos and videos that disappear after STORY_LIFETIME_HOURS (24 unless the client says otherwise)
# ---------------------------------------------------------------------------


def story_media_path(instance, filename):
    """Each upload gets a random name, so nobody can guess another story's file address."""
    extension = os.path.splitext(filename)[1].lower()
    return f"stories/{instance.author_id}/{uuid.uuid4().hex}{extension}"


def story_expiry():
    return timezone.now() + timedelta(hours=settings.STORY_LIFETIME_HOURS)


class Story(models.Model):
    """A photo or video that is shown for a day and then goes (its file is removed with it)."""

    class MediaType(models.TextChoices):
        IMAGE = "image", "Image"
        VIDEO = "video", "Video"

    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="stories")
    media = models.FileField(upload_to=story_media_path)
    media_type = models.CharField(max_length=5, choices=MediaType.choices)
    width = models.PositiveIntegerField(null=True, blank=True)
    height = models.PositiveIntegerField(null=True, blank=True)
    # A small picture, and the cover picture of a video shown while it loads
    thumbnail = models.ImageField(upload_to=story_media_path, blank=True)
    poster = models.ImageField(upload_to=story_media_path, blank=True)
    # Length of a video in seconds
    duration = models.FloatField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    # Fixed when the story is shared, so changing STORY_LIFETIME_HOURS later does not move old stories
    expires_at = models.DateTimeField(default=story_expiry)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [
            # Telling live stories from expired ones, and clearing out the expired
            models.Index(fields=["expires_at"], name="story_expiry_idx"),
            # One person's stories, oldest first (the order they are watched in)
            models.Index(fields=["author", "created_at"], name="story_author_idx"),
        ]

    def __str__(self):
        return f"Story {self.pk} by {self.author_id}"


class StoryView(models.Model):
    """Someone watched a story. Each account counts once per story."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="story_views")
    story = models.ForeignKey(Story, on_delete=models.CASCADE, related_name="views")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "story"], name="one_view_per_story")]

    def __str__(self):
        return f"View by {self.user_id} of story {self.story_id}"


def live_stories(user):
    """
    The stories this person may watch right now: not expired, and from public accounts, themself, or
    private accounts they follow, leaving out blocks either way (the same rule as posts).
    """
    from authentication.models import Follow
    from chat.models import without_blocked

    stories = Story.objects.filter(expires_at__gt=timezone.now())
    follows = Follow.objects.filter(follower=user, following=OuterRef("author"), status=Follow.Status.ACCEPTED)
    return without_blocked(stories, user, "author").alias(viewer_follows=Exists(follows)).filter(
        Q(author__is_private=False) | Q(author=user) | Q(viewer_follows=True)
    )


@receiver(post_delete, sender=Story)
def delete_story_files(sender, instance, **kwargs):
    """Whenever a story goes (deleted, expired, or with its author's account), its files go too."""
    for field in (instance.media, instance.thumbnail, instance.poster):
        if field:
            field.delete(save=False)
