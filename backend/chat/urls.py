from django.urls import path

from .views import (
    BlockView,
    ConversationsView,
    ConversationView,
    MessagesView,
    MessageView,
    PresenceView,
    ReadView,
    StartView,
    TypingView,
    UnreadView,
)

urlpatterns = [
    path("", ConversationsView.as_view(), name="chat-list"),
    path("unread/", UnreadView.as_view(), name="chat-unread"),
    path("start/", StartView.as_view(), name="chat-start"),
    path("presence/", PresenceView.as_view(), name="chat-presence"),
    path("<int:pk>/", ConversationView.as_view(), name="chat-detail"),
    path("<int:pk>/block/", BlockView.as_view(), name="chat-block"),
    path("<int:pk>/messages/", MessagesView.as_view(), name="chat-messages"),
    path("<int:pk>/messages/<int:message_id>/", MessageView.as_view(), name="chat-message"),
    path("<int:pk>/read/", ReadView.as_view(), name="chat-read"),
    path("<int:pk>/typing/", TypingView.as_view(), name="chat-typing"),
]
