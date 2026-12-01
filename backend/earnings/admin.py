from django.contrib import admin

from .models import AdView, Entry, Withdrawal


# Read only: a balance must stay explained by its rows, so nothing is changed by hand here
class ReadOnlyAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(AdView)
class AdViewAdmin(ReadOnlyAdmin):
    list_display = ("id", "user", "ad_title", "day", "started_at", "counted_at")


@admin.register(Entry)
class EntryAdmin(ReadOnlyAdmin):
    list_display = ("id", "user", "kind", "amount_mills", "created_at")


@admin.register(Withdrawal)
class WithdrawalAdmin(ReadOnlyAdmin):
    list_display = ("id", "user", "amount_mills", "status", "created_at", "reviewed_by", "reviewed_at")
