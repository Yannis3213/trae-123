from ninja import NinjaAPI
from ninja.security import django_auth
from django.http import HttpRequest

api = NinjaAPI(
    title='旅行社结算申请单系统 API',
    version='1.0.0',
    description='旅行社-批量导入后校验结算申请单系统',
)


@api.get('/health', tags=['系统'])
def health_check(request):
    return {'status': 'ok', 'message': '服务运行正常'}


from settlement.api.auth import router as auth_router
from settlement.api.applications import router as app_router
from settlement.api.batch import router as batch_router
from settlement.api.supplier import router as supplier_router
from settlement.api.invoice import router as invoice_router
from settlement.api.payment import router as payment_router
from settlement.api.audit import router as audit_router

api.add_router('/auth', auth_router, tags=['认证'])
api.add_router('/applications', app_router, tags=['结算申请单'])
api.add_router('/batch', batch_router, tags=['批量导入'])
api.add_router('/supplier', supplier_router, tags=['供应商结算'])
api.add_router('/invoice', invoice_router, tags=['发票核对'])
api.add_router('/payment', payment_router, tags=['付款申请'])
api.add_router('/audit', audit_router, tags=['审计'])
