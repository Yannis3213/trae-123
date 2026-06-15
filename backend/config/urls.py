from django.contrib import admin
from django.urls import path
from ninja import NinjaAPI
from core.api import router as core_router

api = NinjaAPI(
    title='养老护理院-批量导入后校验餐食服务单系统',
    version='1.0.0',
    description='餐食服务单管理系统 API'
)


@api.exception_handler(ValueError)
def value_error_handler(request, exc):
    return api.create_response(request, {'detail': str(exc)}, status=400)


@api.exception_handler(PermissionError)
def permission_error_handler(request, exc):
    return api.create_response(request, {'detail': str(exc)}, status=403)


api.add_router('', core_router)

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', api.urls),
]
