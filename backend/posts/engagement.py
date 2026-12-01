from urllib.parse import parse_qs, urlparse

from django.db import IntegrityError, transaction
from datetime import datetime, time, timedelta, timezone as dt_timezone

from django.db.models import F, Prefetch
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.pagination import CursorPagination
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from chat.models import without_blocked

from .models import Comment, DailyLikes, Like, Post, PostView, posts_for, visible_posts
from .serializers import PostAuthorSerializer, PostSerializer

# From the proposal: ten likes per UTC day, back to ten at midnight UTC. Comments do not count.
DAILY_LIKE_LIMIT = 10
LIMIT_MESSAGE = f"You have used all {DAILY_LIKE_LIMIT} likes for today. You get {DAILY_LIKE_LIMIT} new likes at midnight UTC."
MAX_COMMENT = 500


def utc_today():
    return timezone.now().date()  # the server runs in UTC (settings.TIME_ZONE)


def likes_left_today(user):
    tally = DailyLikes.objects.filter(user=user, day=utc_today()).first()
    return DAILY_LIKE_LIMIT - (tally.used if tally else 0)


class LikeView(APIView):
    """
    POST /api/posts/<id>/like/ - likes the post (uses one of today's ten likes).
    DELETE /api/posts/<id>/like/ - takes the like back (the like used today is not given back).
    Both answer {liked, like_count, likes_left_today}. A post already liked costs nothing to like again.
    """

    def answer(self, post, liked, user):
        post.refresh_from_db(fields=["like_count"])
        return Response({"liked": liked, "like_count": post.like_count, "likes_left_today": likes_left_today(user)})

    def post(self, request, pk):
        post = get_object_or_404(visible_posts(request.user), pk=pk)
        user = request.user
        if Like.objects.filter(user=user, post=post).exists():
            return self.answer(post, True, user)

        with transaction.atomic():
            # The tally row is locked, so two likes sent at the same moment cannot both pass the limit
            DailyLikes.objects.get_or_create(user=user, day=utc_today())
            tally = DailyLikes.objects.select_for_update().get(user=user, day=utc_today())
            if tally.used >= DAILY_LIKE_LIMIT:
                return Response(
                    {"detail": LIMIT_MESSAGE, "likes_left_today": 0}, status=status.HTTP_429_TOO_MANY_REQUESTS
                )
            try:
                with transaction.atomic():
                    Like.objects.create(user=user, post=post)
            except IntegrityError:
                # Liked by another request in the meantime; nothing more to do
                return self.answer(post, True, user)
            tally.used = F("used") + 1
            tally.save(update_fields=["used"])  # the post's like count follows by itself (models.like_added)
        return self.answer(post, True, user)

    def delete(self, request, pk):
        post = get_object_or_404(visible_posts(request.user), pk=pk)
        Like.objects.filter(user=request.user, post=post).delete()
        return self.answer(post, False, request.user)


class ViewView(APIView):
    """
    POST /api/posts/<id>/view/ - the app saw this post (on screen for a moment, or opened full screen).
    Each account counts once per post and the author's own views are not counted. Answers {view_count}.
    """

    def post(self, request, pk):
        post = get_object_or_404(visible_posts(request.user), pk=pk)
        if post.author_id != request.user.id:
            try:
                with transaction.atomic():
                    PostView.objects.get_or_create(user=request.user, post=post)
            except IntegrityError:
                pass  # counted by another request at the same moment
        post.refresh_from_db(fields=["view_count"])
        return Response({"view_count": post.view_count})


def next_reset():
    """Midnight UTC at the end of today, when the ten likes come back."""
    return datetime.combine(utc_today() + timedelta(days=1), time.min, tzinfo=dt_timezone.utc)


class LikesLeftView(APIView):
    """GET /api/posts/likes-left/ - {likes_left_today, daily_limit, resets_at} for the signed-in user."""

    def get(self, request):
        return Response(
            {
                "likes_left_today": likes_left_today(request.user),
                "daily_limit": DAILY_LIKE_LIMIT,
                "resets_at": next_reset().isoformat().replace("+00:00", "Z"),
            }
        )


class LikeHistoryPagination(CursorPagination):
    """Newest like first, thirty at a time (a grid of ten rows of three)."""

    page_size = 30
    ordering = ("-created_at", "-id")

    def get_paginated_response(self, data):
        link = self.get_next_link()
        cursor = parse_qs(urlparse(link).query).get("cursor", [None])[0] if link else None
        return Response({"results": data, "next_cursor": cursor})


class LikedPostSerializer(serializers.Serializer):
    liked_at = serializers.DateTimeField(source="created_at")
    post = PostSerializer()


class LikeHistoryView(generics.ListAPIView):
    """
    GET /api/posts/liked/ - the posts you have liked, the latest like first (?cursor= for more).
    Each item is {liked_at, post}. A like taken back is no longer in the list.
    """

    serializer_class = LikedPostSerializer
    pagination_class = LikeHistoryPagination

    def get_queryset(self):
        posts = posts_for(self.request.user)
        # The post of each like comes with its author, tags and "liked by me" in two extra queries
        # Likes on posts that are now hidden (an account gone private) are left out
        likes = Like.objects.filter(user=self.request.user, post__in=visible_posts(self.request.user).values("pk"))
        return likes.prefetch_related(Prefetch("post", queryset=posts))


class CommentSerializer(serializers.ModelSerializer):
    author = PostAuthorSerializer(read_only=True)
    # True when the signed-in user may delete it: their own comment, or any comment on their own post
    can_delete = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = ["id", "author", "text", "created_at", "can_delete"]
        read_only_fields = fields

    def get_can_delete(self, comment):
        user = self.context["request"].user
        return comment.author_id == user.id or comment.post.author_id == user.id


class NewCommentSerializer(serializers.Serializer):
    text = serializers.CharField(max_length=MAX_COMMENT)

    def validate_text(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Write something first.")
        return value


class CommentPagination(CursorPagination):
    """Oldest first, like Instagram, twenty at a time."""

    page_size = 20
    ordering = ("created_at", "id")

    def get_paginated_response(self, data):
        link = self.get_next_link()
        cursor = parse_qs(urlparse(link).query).get("cursor", [None])[0] if link else None
        return Response({"results": data, "next_cursor": cursor})


class CommentListCreateView(generics.ListCreateAPIView):
    """
    GET /api/posts/<id>/comments/ - the post's comments, oldest first (?cursor= for the next twenty),
    without those of someone on either side of a block with you.
    POST /api/posts/<id>/comments/ - adds a comment (JSON: text, up to 500 characters).
    """

    serializer_class = CommentSerializer
    pagination_class = CommentPagination
    parser_classes = [JSONParser]

    def get_post(self):
        if not hasattr(self, "_post"):
            self._post = get_object_or_404(visible_posts(self.request.user), pk=self.kwargs["pk"])
        return self._post

    def get_queryset(self):
        comments = Comment.objects.filter(post=self.get_post()).select_related("author", "post")
        return without_blocked(comments, self.request.user, "author")

    def create(self, request, *args, **kwargs):
        post = self.get_post()
        form = NewCommentSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        comment = Comment.objects.create(post=post, author=request.user, text=form.validated_data["text"])
        post.refresh_from_db(fields=["comment_count"])
        data = CommentSerializer(comment, context={"request": request}).data
        return Response({"comment": data, "comment_count": post.comment_count}, status=status.HTTP_201_CREATED)


class CommentDetailView(APIView):
    """DELETE /api/posts/<id>/comments/<comment id>/ - by the comment's writer or the post's author."""

    def delete(self, request, pk, comment_id):
        comment = get_object_or_404(Comment.objects.select_related("post"), pk=comment_id, post_id=pk)
        if request.user.id not in (comment.author_id, comment.post.author_id):
            raise PermissionDenied("You can only delete your own comments, or comments on your own posts.")
        comment.delete()
        count = Post.objects.filter(pk=pk).values_list("comment_count", flat=True).first() or 0
        return Response({"comment_count": count})
