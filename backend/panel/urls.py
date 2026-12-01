from django.urls import path

from . import views

app_name = "panel"

urlpatterns = [
    path("", views.dashboard, name="dashboard"),
    path("login/", views.login_view, name="login"),
    path("logout/", views.logout_view, name="logout"),
    path("users/", views.users, name="users"),
    path("users/<int:pk>/", views.user_detail, name="user"),
    path("users/<int:pk>/suspend/", views.change_suspended, name="set_suspended"),
    path("reports/", views.reports, name="reports"),
    path("ads/", views.ads, name="ads"),
    path("ads/<int:pk>/status/", views.ad_status, name="ad_status"),
    path("ads/<int:pk>/campaign/", views.ad_campaign, name="ad_campaign"),
    path("withdrawals/", views.withdrawals, name="withdrawals"),
    path("withdrawals/<int:pk>/status/", views.withdrawal_status, name="withdrawal_status"),
]
