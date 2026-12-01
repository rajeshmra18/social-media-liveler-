from django.contrib import admin

from .models import Post, Story


@admin.register(Post)
class PostAdmin(admin.ModelAdmin):
    list_display = ("id", "author", "media_type", "created_at")
    list_filter = ("media_type",)
    search_fields = ("author__email", "caption")
    raw_id_fields = ("author",)


@admin.register(Story)
class StoryAdmin(admin.ModelAdmin):
    list_display = ("id", "author", "media_type", "created_at", "expires_at")
    list_filter = ("media_type",)
    search_fields = ("author__email",)
    raw_id_fields = ("author",)
