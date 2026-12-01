"""
Stories: photos and videos shown for a day (see settings.STORY_LIFETIME_HOURS) and then gone.

GET    /api/stories/            - the tray: your own stories, then those of the accounts you follow, grouped by account
POST   /api/stories/            - shares a photo or video (multipart form data: media)
DELETE /api/stories/<id>/       - the author removes the story
POST   /api/stories/<id>/view/  - tells the server the story was watched
"""
from django.db.models import Count, Exists, OuterRef
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.generics import get_object_or_404
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.models import Follow

from .media_processing import optimize_photo, video_tools_available
from .models import Story, StoryView, live_stories
from .serializers import PostAuthorSerializer, PostCreateSerializer

# A longer video is cut after this many seconds
MAX_STORY_SECONDS = 30
# Most accounts the tray shows (yours first)
TRAY_LIMIT = 50


class StorySerializer(serializers.ModelSerializer):
    media = serializers.SerializerMethodField()
    thumbnail = serializers.SerializerMethodField()
    poster = serializers.SerializerMethodField()
    seen_by_me = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()
    # How many accounts watched it; only the author is told
    view_count = serializers.SerializerMethodField()

    class Meta:
        model = Story
        fields = [
            "id",
            "media",
            "media_type",
            "width",
            "height",
            "thumbnail",
            "poster",
            "duration",
            "created_at",
            "expires_at",
            "seen_by_me",
            "is_mine",
            "view_count",
        ]
        read_only_fields = fields

    def get_media(self, story):
        return story.media.url

    def get_thumbnail(self, story):
        return story.thumbnail.url if story.thumbnail else None

    def get_poster(self, story):
        return story.poster.url if story.poster else None

    def _my_id(self):
        request = self.context.get("request")
        return request.user.id if request and request.user.is_authenticated else None

    def get_is_mine(self, story):
        return story.author_id == self._my_id()

    def get_seen_by_me(self, story):
        # The tray loads this with the stories; a single story may need to ask
        if hasattr(story, "viewer_seen"):
            return bool(story.viewer_seen)
        return story.views.filter(user_id=self._my_id()).exists()

    def get_view_count(self, story):
        if story.author_id != self._my_id():
            return None
        return story.watched_by if hasattr(story, "watched_by") else story.views.count()


class StoryCreateSerializer(PostCreateSerializer):
    """A story is a photo or a video of up to MAX_STORY_SECONDS; it has no caption, tags or place."""

    caption = None
    location = None
    tagged_ids = None
    aspect = None
    cover_time = None

    def validate(self, attrs):
        start = attrs.get("trim_start") or 0.0
        end = attrs.get("trim_end")
        if end is None:
            attrs["trim_end"] = start + MAX_STORY_SECONDS
        elif end <= start:
            raise serializers.ValidationError({"trim_end": "The end of the video must come after its start."})
        elif end - start > MAX_STORY_SECONDS + 0.01:
            raise serializers.ValidationError({"trim_end": f"A story can be up to {MAX_STORY_SECONDS} seconds long."})
        return attrs

    def create(self, validated_data):
        story = Story(author=self.context["request"].user, media_type=self.media_type)
        upload = validated_data["media"]

        if self.media_type == Story.MediaType.IMAGE:
            photo, thumbnail, (story.width, story.height) = optimize_photo(upload)
            story.media.save(photo.name, photo, save=False)
            story.thumbnail.save(thumbnail.name, thumbnail, save=False)
        elif video_tools_available():
            self.process_and_attach_video(story, upload, validated_data)
        else:
            # Without FFmpeg the video is kept exactly as it was uploaded
            story.media.save(upload.name, upload, save=False)

        story.save()
        return story


class StoryTrayView(APIView):
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        me = request.user
        followed = list(
            Follow.objects.filter(follower=me, status=Follow.Status.ACCEPTED).values_list("following_id", flat=True)
        )
        stories = (
            live_stories(me)
            .filter(author_id__in=[me.id, *followed])
            .select_related("author")
            .annotate(
                viewer_seen=Exists(StoryView.objects.filter(story=OuterRef("pk"), user=me)),
                watched_by=Count("views"),
            )
            .order_by("created_at", "id")
        )

        groups = {}
        for story in stories:
            groups.setdefault(story.author_id, []).append(story)

        # Yours first; then accounts with something you have not watched; the newest first within each
        def order(group):
            mine = group[0].author_id == me.id
            has_unseen = any(not story.viewer_seen for story in group)
            return (not mine, not has_unseen, -group[-1].created_at.timestamp())

        ordered = sorted(groups.values(), key=order)[:TRAY_LIMIT]
        context = {"request": request}
        return Response(
            [
                {
                    "author": PostAuthorSerializer(group[0].author, context=context).data,
                    "has_unseen": any(not story.viewer_seen for story in group),
                    "stories": StorySerializer(group, many=True, context=context).data,
                }
                for group in ordered
            ]
        )

    def post(self, request):
        serializer = StoryCreateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        story = serializer.save()
        return Response(StorySerializer(story, context={"request": request}).data, status=status.HTTP_201_CREATED)


class StoryDetailView(APIView):
    def delete(self, request, pk):
        story = get_object_or_404(live_stories(request.user), pk=pk)
        if story.author_id != request.user.id:
            raise PermissionDenied("You can only remove your own stories.")
        story.delete()  # its files are removed with it (see models.delete_story_files)
        return Response(status=status.HTTP_204_NO_CONTENT)


class StoryViewView(APIView):
    def post(self, request, pk):
        story = get_object_or_404(live_stories(request.user), pk=pk)
        # The author watching their own story does not count
        if story.author_id != request.user.id:
            StoryView.objects.get_or_create(user=request.user, story=story)
        return Response(status=status.HTTP_204_NO_CONTENT)
