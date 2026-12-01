from django.urls import path

from .views import HistoryView, SummaryView, WithdrawView

urlpatterns = [
    path("", SummaryView.as_view(), name="earnings"),
    path("history/", HistoryView.as_view(), name="earnings-history"),
    path("withdraw/", WithdrawView.as_view(), name="earnings-withdraw"),
]
