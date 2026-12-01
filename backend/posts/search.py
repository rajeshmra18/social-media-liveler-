from django.db.models import Count, Q
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.models import User
from chat.models import Block

from .models import posts_for
from .serializers import PostAuthorSerializer, PostSerializer

RESULT_LIMIT = 20
MAX_QUERY_LENGTH = 100


class AccountResultSerializer(PostAuthorSerializer):
    """An account in the search results: who it is, its short bio and how many posts it has."""

    def to_representation(self, user):
        data = super().to_representation(user)
        data["bio"] = user.bio
        data["post_count"] = user.post_count
        return data


def find_accounts(text, viewer=None):
    """
    Accounts whose name has every word typed (so "asha na" finds Asha Nair). Emails are never searched,
    and the person searching never finds their own account, or someone who blocked them. Someone they
    blocked themself can be found: that profile is where they unblock them.
    """
    accounts = User.objects.filter(is_active=True)
    if viewer is not None and viewer.is_authenticated:
        accounts = accounts.exclude(pk=viewer.pk).exclude(
            Q(pk__in=Block.objects.filter(blocked=viewer).values("blocker"))
            & ~Q(pk__in=Block.objects.filter(blocker=viewer).values("blocked"))
        )
    for word in text.split():
        accounts = accounts.filter(Q(first_name__icontains=word) | Q(last_name__icontains=word))
    return accounts.annotate(post_count=Count("posts")).order_by("first_name", "last_name", "id")[:RESULT_LIMIT]


def find_posts(text, viewer):
    """Posts with the text in their caption (hashtags included) or location, newest first."""
    return posts_for(viewer).filter(Q(caption__icontains=text) | Q(location__icontains=text))[:RESULT_LIMIT]


class SearchView(APIView):
    """
    GET /api/search/?q=<text>&type=all|accounts|posts
    Finds accounts by name and posts by caption, hashtag or location. Twenty of each at most.
    """

    def get(self, request):
        text = request.query_params.get("q", "").strip()[:MAX_QUERY_LENGTH]
        kind = request.query_params.get("type", "all")
        if not text:
            return Response({"accounts": [], "posts": []})

        accounts = posts = []
        if kind in ("all", "accounts"):
            accounts = AccountResultSerializer(find_accounts(text, request.user), many=True).data
        if kind in ("all", "posts"):
            posts = PostSerializer(find_posts(text, request.user), many=True, context={"request": request}).data
        return Response({"accounts": accounts, "posts": posts})
