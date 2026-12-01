from urllib.parse import parse_qs, urlparse

from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from rest_framework import generics, serializers, status
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.pagination import CursorPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from chat.models import blocked_either_way, has_blocked, hidden_from, without_blocked

from .models import Follow, User, can_see_posts
from .serializers import PublicProfileSerializer


class FollowPagination(CursorPagination):
    """Newest first, thirty at a time."""

    page_size = 30
    ordering = ("-created_at", "-id")

    def get_paginated_response(self, data):
        link = self.get_next_link()
        cursor = parse_qs(urlparse(link).query).get("cursor", [None])[0] if link else None
        return Response({"results": data, "next_cursor": cursor})


class PersonSerializer(serializers.Serializer):
    """An account in a followers, following or requests list, with how the signed-in user stands with it."""

    def to_representation(self, user):
        statuses = self.context.get("statuses", {})
        me = self.context["request"].user
        return {
            "id": user.id,
            "name": f"{user.first_name} {user.last_name}".strip() or "Liveler user",
            "profile_photo": user.profile_photo.url if user.profile_photo else None,
            "bio": user.bio,
            "is_me": user.id == me.id,
            "follow_status": statuses.get(user.id, "none"),
        }


def statuses_for(viewer, users):
    """How the viewer stands with each of these accounts, in one query: {user id: "following" | "requested"}."""
    links = Follow.objects.filter(follower=viewer, following__in=[user.id for user in users])
    return {
        following_id: "following" if link_status == Follow.Status.ACCEPTED else "requested"
        for following_id, link_status in links.values_list("following_id", "status")
    }


def profile_answer(request, user):
    user.refresh_from_db()
    return Response(PublicProfileSerializer(user, context={"request": request}).data)


class FollowView(APIView):
    """
    POST /api/profile/<id>/follow/ - follows a public account at once, or asks to follow a private one.
    DELETE /api/profile/<id>/follow/ - unfollows, or takes back a request.
    Both answer with the account's profile (its follow_status and counts) as GET /api/profile/<id>/ does.
    """

    def get_target(self, request, pk):
        user = get_object_or_404(User, pk=pk, is_active=True)
        if user.pk == request.user.pk:
            raise ValidationError({"detail": "You cannot follow yourself."})
        if hidden_from(user, request.user):
            raise NotFound("This account is not available.")
        return user

    def post(self, request, pk):
        user = self.get_target(request, pk)
        if has_blocked(request.user, user):
            raise PermissionDenied("You blocked this account. Unblock it to follow.")
        wanted = Follow.Status.PENDING if user.is_private else Follow.Status.ACCEPTED
        try:
            with transaction.atomic():
                Follow.objects.get_or_create(follower=request.user, following=user, defaults={"status": wanted})
        except IntegrityError:
            pass  # sent twice at the same moment; the first one counts
        return profile_answer(request, user)

    def delete(self, request, pk):
        user = self.get_target(request, pk)
        Follow.objects.filter(follower=request.user, following=user).delete()
        return profile_answer(request, user)


class FollowListView(generics.ListAPIView):
    """
    GET /api/profile/<id>/followers/ and /api/profile/<id>/following/ - the accounts, newest first.
    A private account's lists are only shown to itself and its followers. Neither side of a block sees
    the other's lists, or appears in lists the other opens.
    """

    pagination_class = FollowPagination
    which = "followers"

    def get_queryset(self):
        me = self.request.user
        user = get_object_or_404(User, pk=self.kwargs["pk"], is_active=True)
        if blocked_either_way(me, user):
            raise NotFound("This account is not available.")
        if not can_see_posts(me, user):
            raise PermissionDenied("This account is private.")
        accepted = Follow.objects.filter(status=Follow.Status.ACCEPTED)
        if self.which == "followers":
            links = accepted.filter(following=user, follower__is_active=True).select_related("follower")
            return without_blocked(links, me, "follower")
        links = accepted.filter(follower=user, following__is_active=True).select_related("following")
        return without_blocked(links, me, "following")

    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.get_queryset())
        people = [link.follower if self.which == "followers" else link.following for link in page]
        context = {"request": request, "statuses": statuses_for(request.user, people)}
        return self.get_paginated_response(PersonSerializer(people, many=True, context=context).data)


class FollowersView(FollowListView):
    which = "followers"


class FollowingView(FollowListView):
    which = "following"


class FollowRequestsView(generics.ListAPIView):
    """GET /api/profile/requests/ - people asking to follow you, newest first: [{id, user, created_at}]."""

    pagination_class = FollowPagination

    def get_queryset(self):
        return Follow.objects.filter(
            following=self.request.user, status=Follow.Status.PENDING, follower__is_active=True
        ).select_related("follower")

    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.get_queryset())
        people = [link.follower for link in page]
        context = {"request": request, "statuses": statuses_for(request.user, people)}
        rows = [
            {"id": link.id, "user": PersonSerializer(link.follower, context=context).data, "created_at": link.created_at}
            for link in page
        ]
        return self.get_paginated_response(rows)


def own_request(request, pk):
    return get_object_or_404(Follow, pk=pk, following=request.user, status=Follow.Status.PENDING)


def requests_left(user):
    return Follow.objects.filter(following=user, status=Follow.Status.PENDING).count()


class AcceptFollowRequestView(APIView):
    """POST /api/profile/requests/<request id>/accept/ - lets that person follow you. Answers {requests}."""

    def post(self, request, pk):
        link = own_request(request, pk)
        link.status = Follow.Status.ACCEPTED
        link.save(update_fields=["status"])
        return Response({"requests": requests_left(request.user)})


class DeclineFollowRequestView(APIView):
    """DELETE /api/profile/requests/<request id>/ - turns that person's request down. Answers {requests}."""

    def delete(self, request, pk):
        own_request(request, pk).delete()
        return Response({"requests": requests_left(request.user)}, status=status.HTTP_200_OK)
