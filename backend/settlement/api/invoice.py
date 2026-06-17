from ninja import Router
from django.http import HttpRequest
from datetime import datetime
from settlement.models import InvoiceVerification, SettlementApplication, UserProfile
from settlement.schemas import InvoiceVerificationSchema, InvoiceVerificationUpdate

router = Router()


def get_user_role(user):
    if not user.is_authenticated:
        return ''
    profile = UserProfile.objects.filter(user=user).first()
    return profile.role if profile else ''


@router.get('/{app_id}', response=InvoiceVerificationSchema)
def get_invoice_verification(request: HttpRequest, app_id: int):
    try:
        iv = InvoiceVerification.objects.get(application_id=app_id)
    except InvoiceVerification.DoesNotExist:
        return 404, None

    return InvoiceVerificationSchema(
        id=iv.id,
        invoice_no=iv.invoice_no,
        invoice_amount=float(iv.invoice_amount) if iv.invoice_amount else None,
        invoice_date=iv.invoice_date,
        invoice_type=iv.invoice_type,
        verified=iv.verified,
        verified_by=iv.verified_by.username if iv.verified_by else None,
        verified_at=iv.verified_at,
        mismatch_reason=iv.mismatch_reason,
    )


@router.put('/{app_id}')
def update_invoice_verification(request: HttpRequest, app_id: int, payload: InvoiceVerificationUpdate):
    user = request.user
    role = get_user_role(user)

    if not role:
        return 401, {'error': '请先登录'}

    try:
        iv = InvoiceVerification.objects.get(application_id=app_id)
    except InvoiceVerification.DoesNotExist:
        try:
            app = SettlementApplication.objects.get(id=app_id)
            iv = InvoiceVerification.objects.create(application=app)
        except SettlementApplication.DoesNotExist:
            return 404, {'error': '申请单不存在'}

    iv.invoice_no = payload.invoice_no
    iv.invoice_amount = payload.invoice_amount
    iv.invoice_date = payload.invoice_date
    iv.invoice_type = payload.invoice_type
    iv.mismatch_reason = payload.mismatch_reason
    iv.save()

    return {'message': '发票核对信息更新成功'}


@router.post('/{app_id}/verify')
def verify_invoice(request: HttpRequest, app_id: int, remark: str = ''):
    user = request.user
    role = get_user_role(user)

    if role not in ('invoice_verification', 'operation_head'):
        return 403, {'error': '只有发票核对角色或运营负责人可以核对'}

    try:
        iv = InvoiceVerification.objects.get(application_id=app_id)
    except InvoiceVerification.DoesNotExist:
        return 404, {'error': '发票核对记录不存在'}

    iv.verified = True
    iv.verified_by = user
    iv.verified_at = datetime.now()
    if remark:
        iv.mismatch_reason = remark
    iv.save()

    return {'message': '发票核对成功', 'verified': True}
