from django.urls import path

from .views import AdDetailView, AdFeedView, MyAdsView, WatchedView, WatchView

urlpatterns = [
    path("", MyAdsView.as_view(), name="ad-list"),
    path("feed/", AdFeedView.as_view(), name="ad-feed"),
    path("<int:pk>/", AdDetailView.as_view(), name="ad-detail"),
    path("<int:pk>/watch/", WatchView.as_view(), name="ad-watch"),
    path("<int:pk>/watched/", WatchedView.as_view(), name="ad-watched"),
]
