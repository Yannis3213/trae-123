from ninja import Router, File, Form
from ninja.files import UploadedFile
from ninja.security import HttpBearer
from django.http import HttpRequest
from .services.auth_service import AuthService
from .services.meal_service import MealServiceOrderService
from .schemas import (
    LoginSchema, LoginResponse, UserSchema,
    MealServiceOrderListSchema, MealServiceOrderDetailSchema,
    MealServiceOrderCreateSchema, MealServiceOrderUpdateSchema,
    StatisticsSchema, PaginatedResponse, AuditSchema,
    CorrectSchema, BatchImportResponse,
)

router = Router()


class AuthBearer(HttpBearer):
    def authenticate(self, request: HttpRequest, token: str):
        user = AuthService.get_user_by_token(token)
        if user:
            request.user = user
            return token
        return None


auth = AuthBearer()


@router.post('/auth/login', response=LoginResponse, tags=['认证'])
def login(request, payload: LoginSchema):
    return AuthService.login(payload.username, payload.password)


@router.post('/auth/logout', tags=['认证'], auth=auth)
def logout(request):
    token = request.auth
    AuthService.logout(token)
    return {'message': '退出成功'}


@router.get('/auth/me', response=UserSchema, tags=['认证'], auth=auth)
def get_current_user(request):
    user = request.user
    return UserSchema(
        id=user.id,
        username=user.username,
        real_name=user.real_name or user.username,
        role=user.role,
        role_display=user.get_role_display(),
        department=user.department or '',
    )


@router.get('/orders', response=PaginatedResponse, tags=['餐食服务单'], auth=auth)
def get_orders(
    request,
    page: int = 1,
    page_size: int = 10,
    status: str = '',
    keyword: str = '',
):
    return MealServiceOrderService.get_list(
        user=request.user,
        page=page,
        page_size=page_size,
        status=status,
        keyword=keyword,
    )


@router.get('/orders/{order_id}', response=MealServiceOrderDetailSchema, tags=['餐食服务单'], auth=auth)
def get_order(request, order_id: int):
    return MealServiceOrderService.get_detail(order_id, request.user)


@router.get('/statistics', response=StatisticsSchema, tags=['统计'], auth=auth)
def get_statistics(request):
    return MealServiceOrderService.get_statistics(request.user)


@router.post('/orders', response=MealServiceOrderDetailSchema, tags=['餐食服务单'], auth=auth)
def create_order(request, payload: MealServiceOrderCreateSchema):
    return MealServiceOrderService.create_order(payload, request.user)


@router.put('/orders/{order_id}', response=MealServiceOrderDetailSchema, tags=['餐食服务单'], auth=auth)
def update_order(request, order_id: int, payload: MealServiceOrderUpdateSchema):
    return MealServiceOrderService.update_order(order_id, payload, request.user)


@router.post('/orders/{order_id}/submit', response=MealServiceOrderDetailSchema, tags=['餐食服务单'], auth=auth)
def submit_order(request, order_id: int):
    return MealServiceOrderService.submit_order(order_id, request.user)


@router.post('/orders/{order_id}/audit-pass', response=MealServiceOrderDetailSchema, tags=['餐食服务单'], auth=auth)
def audit_pass(request, order_id: int, payload: AuditSchema = None):
    remark = payload.remark if payload else ''
    return MealServiceOrderService.audit_pass(order_id, remark, request.user)


@router.post('/orders/{order_id}/audit-reject', response=MealServiceOrderDetailSchema, tags=['餐食服务单'], auth=auth)
def audit_reject(request, order_id: int, payload: AuditSchema):
    return MealServiceOrderService.audit_reject(order_id, payload.remark, request.user)


@router.post('/orders/{order_id}/verify-pass', response=MealServiceOrderDetailSchema, tags=['餐食服务单'], auth=auth)
def verify_pass(request, order_id: int, payload: AuditSchema = None):
    remark = payload.remark if payload else ''
    return MealServiceOrderService.verify_pass(order_id, remark, request.user)


@router.post('/orders/{order_id}/verify-reject', response=MealServiceOrderDetailSchema, tags=['餐食服务单'], auth=auth)
def verify_reject(request, order_id: int, payload: AuditSchema):
    return MealServiceOrderService.verify_reject(order_id, payload.remark, request.user)


@router.post('/orders/{order_id}/correct', response=MealServiceOrderDetailSchema, tags=['餐食服务单'], auth=auth)
def correct_order(request, order_id: int, payload: CorrectSchema):
    return MealServiceOrderService.correct_order(order_id, payload, request.user)


@router.post('/orders/batch', tags=['批量操作'], auth=auth)
def batch_operation(request, operation: str, order_ids: list[int]):
    return MealServiceOrderService.batch_operation(order_ids, operation, request.user)


@router.post('/orders/import', response=BatchImportResponse, tags=['批量导入'], auth=auth)
def batch_import(request, file: UploadedFile = File(...)):
    return MealServiceOrderService.batch_import(file, request.user)


@router.get('/roles', tags=['系统'], auth=auth)
def get_roles(request):
    from .models import Role
    return [{'value': r.value, 'label': r.label} for r in Role]


@router.get('/statuses', tags=['系统'], auth=auth)
def get_statuses(request):
    from .models import OrderStatus
    return [{'value': s.value, 'label': s.label} for s in OrderStatus]


@router.get('/check-statuses', tags=['系统'], auth=auth)
def get_check_statuses(request):
    from .models import CheckStatus
    return [{'value': s.value, 'label': s.label} for s in CheckStatus]
