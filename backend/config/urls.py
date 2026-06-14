from django.urls import path
from ninja import NinjaAPI
from apps.api_auth import api as auth_api
from apps.api_applications import api as applications_api
from apps.api_batch import api as batch_api
from apps.api_stats import api as stats_api

api = NinjaAPI(title="小贷公司-批量导入后校验展期申请系统", version="1.0.0", urls_namespace='api')
api.add_router("auth", auth_api)
api.add_router("applications", applications_api)
api.add_router("batch", batch_api)
api.add_router("stats", stats_api)

urlpatterns = [path("api/", api.urls)]
