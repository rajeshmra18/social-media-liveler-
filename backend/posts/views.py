from urllib.parse import parse_qs, urlparse

from django.db.models import BigIntegerField
from django.db.models.functions import Cast, Mod
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import CursorPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from .models import Post, posts_for
from .serializers import PostCaptionSerializer, PostCreateSerializer, PostSerializer


class FeedPagination(CursorPagination):
    """
    Newest first, ten at a time. A cursor (not a page number) keeps the list steady when new
    posts arrive while someone scrolls: nothing shows twice and nothing is skipped.
    """

    page_size = 10
    ordering = ("-created_at", "-id")

    def get_paginated_response(self, data):
        link = self.get_next_link()
        cursor = parse_qs(urlparse(link).query).get("cursor", [None])[0] if link else None
        # The app asks for the next ten with ?cursor=<next_cursor>; null means the end
        return Response({"results": data, "next_cursor": cursor})


class PostListCreateView(generics.ListCreateAPIView):
    """
    GET /api/posts/ - the feed, newest first. ?author=me or ?author=<user id> shows one person's posts,
    and ?type=video (or image) only that kind (a profile's Clips tab).
    POST /api/posts/ - publishes a photo or video (multipart form data: media, caption).
    """

    pagination_class = FeedPagination
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        # Authors and "liked by me" come in the same query, so ten posts cost one query (plus their tags)
        queryset = posts_for(self.request.user)
        author = self.request.query_params.get("author")
        if author == "me":
            queryset = queryset.filter(author=self.request.user)
        elif author and author.isdigit():
            queryset = queryset.filter(author_id=int(author))
        media_type = self.request.query_params.get("type")
        if media_type in (Post.MediaType.IMAGE, Post.MediaType.VIDEO):
            queryset = queryset.filter(media_type=media_type)
        return queryset

    def get_serializer_class(self):
        return PostCreateSerializer if self.request.method == "POST" else PostSerializer

    def create(self, request, *args, **kwargs):
        serializer = PostCreateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        post = serializer.save()
        return Response(PostSerializer(post, context={"request": request}).data, status=status.HTTP_201_CREATED)


# A prime larger than any post id. Each id is turned into a number by multiplying two different
# "id times a, plus b, modulo the prime" values, so neighbouring ids land far apart. The numbers
# depend only on the seed, which gives a scrambled order that stays the same for one seed.
SHUFFLE_PRIME = 2_147_483_647
DISCOVER_PAGE_SIZE = 10


def _whole_number(request, name, default):
    value = request.query_params.get(name, default)
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise ValidationError({name: "Must be a whole number."})
    if number < 0:
        raise ValidationError({name: "Must not be negative."})
    return number


class DiscoverView(generics.GenericAPIView):
    """
    GET /api/posts/discover/?seed=<number>&offset=<n> - everyone's posts in a shuffled order, ten at a time.
    The same seed always gives the same order, so scrolling never repeats or skips a post; a new seed
    (the app picks one on every refresh) gives a new order. The answer holds next_offset, null at the end.
    """

    serializer_class = PostSerializer

    def get_queryset(self):
        return posts_for(self.request.user)

    def get(self, request):
        seed = _whole_number(request, "seed", 1)
        offset = _whole_number(request, "offset", 0)

        def residue(multiplier_base, shift_base):
            multiplier = 1 + (seed * multiplier_base) % (SHUFFLE_PRIME - 1)
            shift = (seed * shift_base + 977) % SHUFFLE_PRIME
            return Mod(Cast("id", BigIntegerField()) * multiplier + shift, SHUFFLE_PRIME)

        shuffled = self.get_queryset().annotate(
            shuffle=Mod(residue(2_654_435_761, 40_503) * residue(2_246_822_519, 65_537), SHUFFLE_PRIME)
        ).order_by("shuffle", "id")

        # One extra post tells whether there is a next page, without counting the whole table
        page = list(shuffled[offset : offset + DISCOVER_PAGE_SIZE + 1])
        has_more = len(page) > DISCOVER_PAGE_SIZE
        data = self.get_serializer(page[:DISCOVER_PAGE_SIZE], many=True).data
        return Response({"results": data, "next_offset": offset + DISCOVER_PAGE_SIZE if has_more else None})


class PostDetailView(generics.GenericAPIView):
    """
    PATCH /api/posts/<id>/ - the author changes the caption (JSON or form data: caption).
    DELETE /api/posts/<id>/ - the author removes the post and its file.
    """

    serializer_class = PostSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    http_method_names = ["patch", "delete", "options"]

    def get_queryset(self):
        return posts_for(self.request.user)

    def get_own_post(self):
        post = self.get_object()
        if post.author_id != self.request.user.id:
            raise PermissionDenied("You can only change your own posts.")
        return post

    def patch(self, request, pk):
        post = self.get_own_post()
        form = PostCaptionSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        post.caption = form.validated_data["caption"].strip()
        post.save(update_fields=["caption"])
        return Response(self.get_serializer(post).data)

    def delete(self, request, pk):
        post = self.get_own_post()
        post.delete()  # its file is removed with it (see models.delete_media_file)
        return Response(status=status.HTTP_204_NO_CONTENT)
