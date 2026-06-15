from django.contrib import admin
from django.urls import path
from ninja import NinjaAPI
from core.api import router as core_router

api = NinjaAPI(
    title='养老护理院-批量导入后校验餐食服务单系统',
    version='1.0.0',
    description='餐食服务单管理系统 API'
)

api.add_router('', core_router)

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', api.urls),
]
