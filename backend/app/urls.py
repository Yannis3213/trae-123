from django.contrib import admin
from django.urls import path
from django.http import HttpResponseRedirect
from app.api import api


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', api.urls),
    path('', lambda request: HttpResponseRedirect('/api/docs')),
]
