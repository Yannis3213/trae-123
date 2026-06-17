from ninja import Router
from django.http import HttpRequest
from datetime import datetime
from settlement.models import PaymentRequest, SettlementApplication, UserProfile
from settlement.schemas import PaymentRequestSchema, PaymentRequestUpdate

router = Router()


def get_user_role(user):
    if not user.is_authenticated:
        return ''
    profile = UserProfile.objects.filter(user=user).first()
    return profile.role if profile else ''


@router.get('/{app_id}', response=PaymentRequestSchema)
def get_payment_request(request: HttpRequest, app_id: int):
    try:
        pr = PaymentRequest.objects.get(application_id=app_id)
    except PaymentRequest.DoesNotExist:
        return 404, None

    return PaymentRequestSchema(
        id=pr.id,
        request_no=pr.request_no,
        payee_name=pr.payee_name,
        payment_amount=float(pr.payment_amount) if pr.payment_amount else None,
        payment_method=pr.payment_method,
        payment_date=pr.payment_date,
        status=pr.status,
        evidence_complete=pr.evidence_complete,
        approved_by=pr.approved_by.username if pr.approved_by else None,
        approved_at=pr.approved_at,
    )


@router.put('/{app_id}')
def update_payment_request(request: HttpRequest, app_id: int, payload: PaymentRequestUpdate):
    user = request.user
    role = get_user_role(user)

    if not role:
        return 401, {'error': '请先登录'}

    try:
        pr = PaymentRequest.objects.get(application_id=app_id)
    except PaymentRequest.DoesNotExist:
        try:
            app = SettlementApplication.objects.get(id=app_id)
            pr = PaymentRequest.objects.create(application=app)
        except SettlementApplication.DoesNotExist:
            return 404, {'error': '申请单不存在'}

    pr.request_no = payload.request_no
    pr.payee_name = payload.payee_name
    pr.payment_amount = payload.payment_amount
    pr.payment_method = payload.payment_method
    pr.payment_date = payload.payment_date
    pr.evidence_complete = payload.evidence_complete
    pr.save()

    return {'message': '付款申请信息更新成功'}


@router.post('/{app_id}/approve')
def approve_payment(request: HttpRequest, app_id: int, remark: str = ''):
    user = request.user
    role = get_user_role(user)

    if role not in ('payment_application', 'operation_head'):
        return 403, {'error': '只有付款申请角色或运营负责人可以审批'}

    try:
        pr = PaymentRequest.objects.get(application_id=app_id)
    except PaymentRequest.DoesNotExist:
        return 404, {'error': '付款申请记录不存在'}

    pr.status = 'approved'
    pr.approved_by = user
    pr.approved_at = datetime.now()
    pr.save()

    return {'message': '付款审批通过', 'status': 'approved'}
