from django.urls import path
from ninja import NinjaAPI
from clue.api import router as clue_router

api = NinjaAPI(title="派出所-批量导入后校验线索核查单系统", version="1.0.0", openapi_url="/openapi.json")
api.add_router("/clue", clue_router)

urlpatterns = [
    path("api/", api.urls),
]
