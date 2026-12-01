from django.urls import path

from .views import NotificationListView, ReadView, UnreadView

urlpatterns = [
    path("", NotificationListView.as_view(), name="notification-list"),
    path("unread/", UnreadView.as_view(), name="notification-unread"),
    path("read/", ReadView.as_view(), name="notification-read"),
]
