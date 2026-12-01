from django.contrib import admin

from .models import Ad


@admin.register(Ad)
class AdAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "owner", "status", "created_at", "reviewed_by")
    list_filter = ("status",)
    search_fields = ("title", "owner__email")
    raw_id_fields = ("owner", "reviewed_by")
