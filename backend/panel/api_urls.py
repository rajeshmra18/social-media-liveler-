from django.urls import path

from . import api

urlpatterns = [
    path("dashboard/", api.DashboardView.as_view(), name="admin-api-dashboard"),
    path("users/", api.UsersView.as_view(), name="admin-api-users"),
    path("users/<int:pk>/", api.UserView.as_view(), name="admin-api-user"),
    path("users/<int:pk>/suspend/", api.SuspendView.as_view(), name="admin-api-suspend"),
    path("reports/", api.ReportsView.as_view(), name="admin-api-reports"),
    path("ads/", api.AdsView.as_view(), name="admin-api-ads"),
    path("ads/<int:pk>/status/", api.AdStatusView.as_view(), name="admin-api-ad-status"),
    path("ads/<int:pk>/campaign/", api.AdCampaignView.as_view(), name="admin-api-ad-campaign"),
    path("withdrawals/", api.WithdrawalsView.as_view(), name="admin-api-withdrawals"),
    path("withdrawals/<int:pk>/status/", api.WithdrawalStatusView.as_view(), name="admin-api-withdrawal-status"),
]
