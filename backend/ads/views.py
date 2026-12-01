"""
Ads people submit. A new ad waits for the admin team, who approve it and put it live.

GET    /api/ads/       - your ads, grouped by status
POST   /api/ads/       - submits a video (multipart form data: title, media)
DELETE /api/ads/<id>/  - removes one of your ads and its files

GET    /api/ads/feed/          - live ads to show between clips, those that can still pay you first
POST   /api/ads/<id>/watch/    - an ad started playing on your screen; answers how long it must play
POST   /api/ads/<id>/watched/  - it played that long; answers {rewarded, earned, balance, today}
"""
from django.db.models import Exists, OuterRef
from rest_framework import serializers, status
from rest_framework.generics import get_object_or_404
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from chat.models import without_blocked
from earnings.models import (
    REWARD_MILLS_PER_VIEW,
    AdView,
    balance_of,
    earned_today,
    finish_watching,
    seconds_to_watch,
    start_watching,
    usd,
    utc_today,
)
from posts.media_processing import video_tools_available
from posts.serializers import PostCreateSerializer

from .models import Ad, complete_expired_ads, running_ads


class AdSerializer(serializers.ModelSerializer):
    media = serializers.SerializerMethodField()
    thumbnail = serializers.SerializerMethodField()
    poster = serializers.SerializerMethodField()

    class Meta:
        model = Ad
        fields = ["id", "title", "media", "thumbnail", "poster", "width", "height", "duration", "status", "created_at"]
        read_only_fields = fields

    def get_media(self, ad):
        return ad.media.url

    def get_thumbnail(self, ad):
        return ad.thumbnail.url if ad.thumbnail else None

    def get_poster(self, ad):
        return ad.poster.url if ad.poster else None


class AdCreateSerializer(PostCreateSerializer):
    """Uses the post upload's checks and video handling; an ad must be a video and has a title."""

    title = serializers.CharField(max_length=100)
    caption = None
    location = None
    tagged_ids = None

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Give the ad a title.")
        return value

    def validate_media(self, file):
        file = super().validate_media(file)
        if self.media_type != "video":
            raise serializers.ValidationError("An ad must be a video.")
        return file

    def create(self, validated_data):
        ad = Ad(owner=self.context["request"].user, title=validated_data["title"])
        upload = validated_data["media"]
        if video_tools_available():
            self.process_and_attach_video(ad, upload, validated_data)
        else:
            # Without FFmpeg the video is kept exactly as it was uploaded
            ad.media.save(upload.name, upload, save=False)
        ad.save()
        return ad


class MyAdsView(APIView):
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        complete_expired_ads()
        groups = {choice: [] for choice in Ad.Status.values}
        for ad in request.user.ads.all():
            groups[ad.status].append(AdSerializer(ad).data)
        return Response(groups)

    def post(self, request):
        form = AdCreateSerializer(data=request.data, context={"request": request})
        form.is_valid(raise_exception=True)
        return Response(AdSerializer(form.save()).data, status=status.HTTP_201_CREATED)


# Enough for a long scroll; the app goes round them again after that
FEED_SIZE = 10


def _others_live_ads(user):
    """Live ads from other people, leaving out anyone on either side of a block with this person."""
    ads = running_ads().exclude(owner=user)
    return without_blocked(ads, user, "owner")


class AdFeedView(APIView):
    def get(self, request):
        complete_expired_ads()
        paid_today = AdView.objects.filter(
            user=request.user, ad=OuterRef("pk"), day=utc_today(), counted_at__isnull=False
        )
        ads = _others_live_ads(request.user).annotate(paid_today=Exists(paid_today)).order_by("paid_today", "?")
        return Response({"results": AdSerializer(ads[:FEED_SIZE], many=True).data})


class WatchView(APIView):
    def post(self, request, pk):
        ad = get_object_or_404(_others_live_ads(request.user), pk=pk)
        start_watching(request.user, ad)
        return Response({"seconds": seconds_to_watch(ad)})


class WatchedView(APIView):
    def post(self, request, pk):
        ad = get_object_or_404(Ad, pk=pk)
        rewarded = finish_watching(request.user, ad)
        return Response(
            {
                "rewarded": rewarded,
                "earned": usd(REWARD_MILLS_PER_VIEW if rewarded else 0),
                "balance": usd(balance_of(request.user)),
                "today": usd(earned_today(request.user)),
            }
        )


class AdDetailView(APIView):
    def delete(self, request, pk):
        # Someone else's ad answers the same as one that does not exist
        get_object_or_404(request.user.ads, pk=pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
