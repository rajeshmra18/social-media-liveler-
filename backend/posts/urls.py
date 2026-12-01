from django.urls import path

from .engagement import CommentDetailView, CommentListCreateView, LikeHistoryView, LikesLeftView, LikeView, ViewView
from .views import DiscoverView, PostDetailView, PostListCreateView

urlpatterns = [
    path("", PostListCreateView.as_view(), name="post-list"),
    path("discover/", DiscoverView.as_view(), name="post-discover"),
    path("likes-left/", LikesLeftView.as_view(), name="likes-left"),
    path("liked/", LikeHistoryView.as_view(), name="liked-posts"),
    path("<int:pk>/", PostDetailView.as_view(), name="post-detail"),
    path("<int:pk>/like/", LikeView.as_view(), name="post-like"),
    path("<int:pk>/view/", ViewView.as_view(), name="post-view"),
    path("<int:pk>/comments/", CommentListCreateView.as_view(), name="post-comments"),
    path("<int:pk>/comments/<int:comment_id>/", CommentDetailView.as_view(), name="post-comment-detail"),
]
