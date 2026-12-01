from django.contrib import admin

from .models import Conversation


# Message text is private, so it is not listed here
@admin.register(Conversation)
class ConversationAdmin(admin.ModelAdmin):
    list_display = ("id", "user_low", "user_high", "created_at", "last_message_at")
    raw_id_fields = ("user_low", "user_high")
