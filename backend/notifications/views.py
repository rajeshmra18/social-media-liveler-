"""
Who liked or commented on your posts, and who follows you or asked to.

GET  /api/notifications/          - yours, newest first, 30 at a time (?cursor= for more)
GET  /api/notifications/unread/   - {unread}: how many you have not seen, for the mark on the top bar
POST /api/notifications/read/     - marks them all as seen
"""
from urllib.parse import parse_qs, urlparse

from django.db.models import Prefetch
from rest_framework import generics
from rest_framework.pagination import CursorPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.follows import statuses_for
from chat.models import without_blocked
from posts.models import posts_for
from posts.serializers import PostAuthorSerializer, PostSerializer

from .models import Notification


def notifications_for(user):
    """Yours, without those from closed accounts or from someone on either side of a block with you."""
    notifications = Notification.objects.filter(recipient=user, actor__is_active=True)
    return without_blocked(notifications, user, "actor")


class NotificationPagination(CursorPagination):
    page_size = 30
    ordering = ("-created_at", "-id")

    def get_paginated_response(self, data):
        link = self.get_next_link()
        cursor = parse_qs(urlparse(link).query).get("cursor", [None])[0] if link else None
        return Response({"results": data, "next_cursor": cursor})


class NotificationListView(generics.ListAPIView):
    pagination_class = NotificationPagination

    def get_queryset(self):
        me = self.request.user
        return (
            notifications_for(me)
            .select_related("actor", "comment")
            .prefetch_related(Prefetch("post", queryset=posts_for(me)))
        )

    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.get_queryset())
        statuses = statuses_for(request.user, [notification.actor for notification in page])
        context = {"request": request}
        rows = [
            {
                "id": notification.id,
                "kind": notification.kind,
                "actor": PostAuthorSerializer(notification.actor).data,
                "follow_status": statuses.get(notification.actor_id, "none"),
                "post": PostSerializer(notification.post, context=context).data if notification.post else None,
                "comment": notification.comment.text if notification.comment else None,
                "read": notification.read,
                "created_at": notification.created_at,
            }
            for notification in page
        ]
        return self.get_paginated_response(rows)


class UnreadView(APIView):
    def get(self, request):
        return Response({"unread": notifications_for(request.user).filter(read=False).count()})


class ReadView(APIView):
    def post(self, request):
        Notification.objects.filter(recipient=request.user, read=False).update(read=True)
        return Response({"unread": 0})
