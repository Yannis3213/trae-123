from ninja import Router
from django.http import HttpRequest
from datetime import datetime
from decimal import Decimal
from settlement.models import (
    InvoiceVerification, SettlementApplication, UserProfile, OperationLog
)
from settlement.schemas import InvoiceVerificationSchema, InvoiceVerificationUpdate

router = Router()


def get_user_role(user):
    if not user.is_authenticated:
        return ''
    profile = UserProfile.objects.filter(user=user).first()
    return profile.role if profile else ''


def add_log(application, action, operator, remark=''):
    role = get_user_role(operator) if operator and operator.is_authenticated else ''
    OperationLog.objects.create(
        application=application,
        action=action,
        operator=operator if operator and operator.is_authenticated else None,
        operator_role=role,
        remark=remark,
        old_status=application.status,
        new_status=application.status,
    )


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

    if role not in ('invoice_verification', 'operation_specialist', 'guide_supervisor', 'operation_head'):
        return 403, {'error': '您没有权限修改发票核对信息'}

    try:
        iv = InvoiceVerification.objects.get(application_id=app_id)
        app = iv.application
    except InvoiceVerification.DoesNotExist:
        try:
            app = SettlementApplication.objects.get(id=app_id)
            iv = InvoiceVerification.objects.create(application=app)
        except SettlementApplication.DoesNotExist:
            return 404, {'error': '申请单不存在'}

    if app.status == 'approved':
        return 400, {'error': '申请单已验收通过，不可再修改'}

    changes = []
    if iv.invoice_no != payload.invoice_no:
        changes.append(f'发票号: {iv.invoice_no or "空"} → {payload.invoice_no or "空"}')
    if iv.invoice_amount != payload.invoice_amount and payload.invoice_amount is not None:
        changes.append(f'发票金额变更')
    if str(iv.invoice_date) != str(payload.invoice_date):
        changes.append(f'开票日期变更')

    iv.invoice_no = payload.invoice_no
    iv.invoice_amount = payload.invoice_amount
    iv.invoice_date = payload.invoice_date
    iv.invoice_type = payload.invoice_type
    iv.mismatch_reason = payload.mismatch_reason

    if iv.verified and role != 'operation_head':
        iv.verified = False
        iv.verified_by = None
        iv.verified_at = None
        changes.append('已核对状态被重置（修改后需重新核对）')

    iv.save()

    remark = '更新发票核对信息'
    if changes:
        remark += '；' + '; '.join(changes)
    add_log(app, 'invoice_update', user, remark)

    return {'message': '发票核对信息更新成功', 'verified': iv.verified}


@router.post('/{app_id}/verify')
def verify_invoice(request: HttpRequest, app_id: int, remark: str = ''):
    user = request.user
    role = get_user_role(user)

    if role not in ('invoice_verification', 'operation_head'):
        return 403, {'error': '只有发票核对角色或运营负责人可以核对'}

    try:
        iv = InvoiceVerification.objects.get(application_id=app_id)
        app = iv.application
    except InvoiceVerification.DoesNotExist:
        return 404, {'error': '发票核对记录不存在'}

    if not iv.invoice_no:
        return 400, {'error': '发票号码不能为空'}

    if not iv.invoice_amount or iv.invoice_amount <= 0:
        return 400, {'error': '发票金额不能为空且必须大于0'}

    if not iv.invoice_date:
        return 400, {'error': '开票日期不能为空'}

    try:
        ss = app.supplier_settlement
        if not ss.verified:
            return 400, {'error': '请先完成供应商结算核对，再进行发票核对'}
    except Exception:
        pass

    if iv.invoice_amount and abs(float(iv.invoice_amount) - float(app.total_amount)) > 0.01:
        iv.mismatch_reason = f'发票金额({iv.invoice_amount})与结算金额({app.total_amount})不符，差异：{abs(float(iv.invoice_amount) - float(app.total_amount)):.2f}'
        iv.save()
        return 400, {'error': f'发票金额与结算金额不符，请核对（差异 {abs(float(iv.invoice_amount) - float(app.total_amount)):.2f} 元）'}

    iv.verified = True
    iv.verified_by = user
    iv.verified_at = datetime.now()
    if remark:
        iv.mismatch_reason = remark
    iv.save()

    add_log(app, 'invoice_verify', user, f'发票核对通过，发票号：{iv.invoice_no}，金额：{iv.invoice_amount}')

    return {'message': '发票核对成功', 'verified': True}
