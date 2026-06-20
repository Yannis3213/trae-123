from ninja import NinjaAPI
from django.http import HttpResponse

api = NinjaAPI(
    title='供应链金融平台-批量导入后校验风险预警单 API',
    version='1.0.0',
    description='风险预警单系统后端接口，按角色分为登记员、审核主管、复核负责人三类接口',
)

from .registrar import router as registrar_router
from .auditor import router as auditor_router
from .reviewer import router as reviewer_router

api.add_router('/registrar', registrar_router)
api.add_router('/auditor', auditor_router)
api.add_router('/reviewer', reviewer_router)


@api.get('/health', tags=['系统'])
def health_check(request):
    return {'status': 'ok', 'service': 'risk-warning-api'}


@api.get('/roles', tags=['系统'])
def list_roles(request):
    return [
        {'role': 'registrar', 'role_name': '风险预警登记员', 'name': '张明'},
        {'role': 'auditor', 'role_name': '风险预警审核主管', 'name': '李华'},
        {'role': 'reviewer', 'role_name': '供应链金融平台复核负责人', 'name': '王芳'},
    ]
