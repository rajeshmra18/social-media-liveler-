from django.urls import path

from .follows import (
    AcceptFollowRequestView,
    DeclineFollowRequestView,
    FollowersView,
    FollowingView,
    FollowRequestsView,
    FollowView,
)
from .views import DeleteAccountView, ProfileMeView, PublicProfileView

urlpatterns = [
    path("me/", ProfileMeView.as_view(), name="profile-me"),
    path("me/delete/", DeleteAccountView.as_view(), name="profile-delete"),
    path("requests/", FollowRequestsView.as_view(), name="follow-requests"),
    path("requests/<int:pk>/accept/", AcceptFollowRequestView.as_view(), name="follow-request-accept"),
    path("requests/<int:pk>/", DeclineFollowRequestView.as_view(), name="follow-request-decline"),
    path("<int:pk>/", PublicProfileView.as_view(), name="profile-public"),
    path("<int:pk>/follow/", FollowView.as_view(), name="profile-follow"),
    path("<int:pk>/followers/", FollowersView.as_view(), name="profile-followers"),
    path("<int:pk>/following/", FollowingView.as_view(), name="profile-following"),
]
