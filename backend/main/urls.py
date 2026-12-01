"""
URL configuration for main project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
import re

from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path

from posts.search import SearchView

from .media_serve import serve_media

urlpatterns = [
    path('admin/', admin.site.urls),
    path('panel/', include('panel.urls')),
    path('api/admin/', include('panel.api_urls')),
    path('api/auth/', include('authentication.urls')),
    path('api/profile/', include('authentication.profile_urls')),
    path('api/posts/', include('posts.urls')),
    path('api/stories/', include('posts.story_urls')),
    path('api/search/', SearchView.as_view()),
    path('api/chat/', include('chat.urls')),
    path('api/ads/', include('ads.urls')),
    path('api/notifications/', include('notifications.urls')),
    path('api/earnings/', include('earnings.urls')),
]

if settings.DEBUG:
    # Uploaded files, with support for the byte ranges that video players ask for
    urlpatterns += [
        re_path(r"^%s(?P<path>.*)$" % re.escape(settings.MEDIA_URL.lstrip("/")), serve_media),
    ]
