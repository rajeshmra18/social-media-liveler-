import os
import tempfile

from rest_framework import serializers

from .media_checks import (
    ALLOWED_MESSAGE,
    MAX_IMAGE_BYTES,
    MAX_VIDEO_BYTES,
    read_image_size,
    sniff_media_type,
)
from .media_processing import (
    ASPECT_CHOICES,
    MediaError,
    optimize_photo,
    process_video,
    video_tools_available,
)
from authentication.models import User
from chat.models import without_blocked

from .models import Post

# Most accounts one post can tag
MAX_TAGGED = 20


class PostAuthorSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.SerializerMethodField()
    # Address of the photo relative to the server, or null
    profile_photo = serializers.SerializerMethodField()

    def get_name(self, user):
        return f"{user.first_name} {user.last_name}".strip() or user.email

    def get_profile_photo(self, user):
        return user.profile_photo.url if user.profile_photo else None


class PostSerializer(serializers.ModelSerializer):
    """A post as the feed and profile show it."""

    author = PostAuthorSerializer(read_only=True)
    # The accounts tagged in the post (the views load them together with the posts)
    tagged = PostAuthorSerializer(source="tagged_people", many=True, read_only=True)
    media = serializers.SerializerMethodField()
    # Small picture of the post, and the cover picture of a video (relative to the server), or null
    thumbnail = serializers.SerializerMethodField()
    poster = serializers.SerializerMethodField()
    liked_by_me = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()

    class Meta:
        model = Post
        fields = [
            "id",
            "author",
            "caption",
            "location",
            "tagged",
            "media",
            "media_type",
            "width",
            "height",
            "thumbnail",
            "poster",
            "duration",
            "created_at",
            "like_count",
            "comment_count",
            "view_count",
            "liked_by_me",
            "is_mine",
        ]
        read_only_fields = fields

    def get_media(self, post):
        return post.media.url

    def get_thumbnail(self, post):
        return post.thumbnail.url if post.thumbnail else None

    def get_poster(self, post):
        return post.poster.url if post.poster else None

    def get_liked_by_me(self, post):
        # Lists load this with the posts (see models.posts_for); a single post may need to ask
        if hasattr(post, "viewer_liked"):
            return bool(post.viewer_liked)
        request = self.context.get("request")
        if not (request and request.user.is_authenticated):
            return False
        return post.likes.filter(user=request.user).exists()

    def get_is_mine(self, post):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and post.author_id == request.user.id)


class PostCreateSerializer(serializers.Serializer):
    media = serializers.FileField()
    caption = serializers.CharField(max_length=2200, allow_blank=True, required=False, default="")
    location = serializers.CharField(max_length=100, allow_blank=True, required=False, default="")
    # Ids of the accounts to tag (sent once for each account)
    tagged_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), required=False, default=list, max_length=MAX_TAGGED
    )

    # Choices made in the video editor. They only matter for videos.
    trim_start = serializers.FloatField(min_value=0, required=False)
    trim_end = serializers.FloatField(min_value=0, required=False)
    cover_time = serializers.FloatField(min_value=0, required=False)
    aspect = serializers.ChoiceField(choices=ASPECT_CHOICES, required=False, default="original")
    muted = serializers.BooleanField(required=False, default=False)

    def validate_media(self, file):
        media_type = sniff_media_type(file)
        if media_type is None:
            raise serializers.ValidationError(ALLOWED_MESSAGE)

        if media_type == Post.MediaType.IMAGE:
            if file.size > MAX_IMAGE_BYTES:
                raise serializers.ValidationError("The photo must be 10 MB or smaller.")
            try:
                read_image_size(file)
            except ValueError as error:
                raise serializers.ValidationError(str(error))
        elif file.size > MAX_VIDEO_BYTES:
            raise serializers.ValidationError("The video must be 50 MB or smaller.")

        self.media_type = media_type
        return file

    def validate_tagged_ids(self, ids):
        unique = list(dict.fromkeys(ids))
        accounts = User.objects.filter(id__in=unique, is_active=True)
        people = list(without_blocked(accounts, self.context["request"].user, "pk"))
        if len(people) != len(unique):
            raise serializers.ValidationError("Some of the tagged people could not be found.")
        self.tagged_people = people
        return unique

    def validate(self, attrs):
        start, end = attrs.get("trim_start"), attrs.get("trim_end")
        if start is not None and end is not None and end <= start:
            raise serializers.ValidationError({"trim_end": "The end of the video must come after its start."})
        return attrs

    def create(self, validated_data):
        post = Post(
            author=self.context["request"].user,
            media_type=self.media_type,
            caption=validated_data.get("caption", "").strip(),
            location=validated_data.get("location", "").strip(),
        )
        upload = validated_data["media"]

        if self.media_type == Post.MediaType.IMAGE:
            photo, thumbnail, (post.width, post.height) = optimize_photo(upload)
            post.media.save(photo.name, photo, save=False)
            post.thumbnail.save(thumbnail.name, thumbnail, save=False)
        elif video_tools_available():
            self.process_and_attach_video(post, upload, validated_data)
        else:
            # Without FFmpeg the video is kept exactly as it was uploaded
            post.media.save(upload.name, upload, save=False)

        post.save()
        post.tagged_people.set(getattr(self, "tagged_people", []))
        return post

    def process_and_attach_video(self, post, upload, options):
        with tempfile.TemporaryDirectory() as folder:
            source = os.path.join(folder, "upload")
            with open(source, "wb") as file:
                for chunk in upload.chunks():
                    file.write(chunk)
            try:
                result = process_video(
                    source,
                    trim_start=options.get("trim_start"),
                    trim_end=options.get("trim_end"),
                    muted=options.get("muted", False),
                    cover_time=options.get("cover_time"),
                    aspect=options.get("aspect", "original"),
                )
            except MediaError as error:
                raise serializers.ValidationError({"media": str(error)})

        post.width, post.height, post.duration = result.width, result.height, result.duration
        post.media.save(result.video.name, result.video, save=False)
        post.poster.save(result.poster.name, result.poster, save=False)
        post.thumbnail.save(result.thumbnail.name, result.thumbnail, save=False)


class PostCaptionSerializer(serializers.Serializer):
    """Editing a post changes its caption only; the photo or video stays as it was published."""

    caption = serializers.CharField(max_length=2200, allow_blank=True)
