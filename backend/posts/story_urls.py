from django.urls import path

from .stories import StoryDetailView, StoryTrayView, StoryViewView

urlpatterns = [
    path("", StoryTrayView.as_view(), name="story-tray"),
    path("<int:pk>/", StoryDetailView.as_view(), name="story-detail"),
    path("<int:pk>/view/", StoryViewView.as_view(), name="story-view"),
]
