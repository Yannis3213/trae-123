from django.contrib import admin
from django.urls import path
from django.http import HttpResponseRedirect
from risk_warning.api import api

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', api.urls),
    path('', lambda r: HttpResponseRedirect('/api/docs')),
]
