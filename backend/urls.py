from django.urls import path
from django.http import HttpResponseRedirect

from warehouse.api import api


urlpatterns = [
    path('api/', api.urls),
    path('', lambda request: HttpResponseRedirect('/api/docs')),
]
