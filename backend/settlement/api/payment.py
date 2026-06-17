from ninja import Router
from django.http import HttpRequest
from datetime import datetime
from settlement.models import (
    PaymentRequest, SettlementApplication, UserProfile, OperationLog
)
from settlement.schemas import PaymentRequestSchema, PaymentRequestUpdate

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

    if role not in ('payment_application', 'operation_specialist', 'guide_supervisor', 'operation_head'):
        return 403, {'error': '您没有权限修改付款申请信息'}

    try:
        pr = PaymentRequest.objects.get(application_id=app_id)
        app = pr.application
    except PaymentRequest.DoesNotExist:
        try:
            app = SettlementApplication.objects.get(id=app_id)
            pr = PaymentRequest.objects.create(application=app)
        except SettlementApplication.DoesNotExist:
            return 404, {'error': '申请单不存在'}

    if app.status == 'approved':
        return 400, {'error': '申请单已验收通过，不可再修改'}

    changes = []
    if pr.request_no != payload.request_no:
        changes.append(f'付款申请单号: {pr.request_no or "空"} → {payload.request_no or "空"}')
    if pr.payee_name != payload.payee_name:
        changes.append(f'收款方变更')
    if pr.payment_method != payload.payment_method:
        changes.append(f'付款方式: {pr.payment_method or "空"} → {payload.payment_method or "空"}')
    if pr.evidence_complete != payload.evidence_complete:
        changes.append(f'证据齐全：{"是" if payload.evidence_complete else "否"}')

    pr.request_no = payload.request_no
    pr.payee_name = payload.payee_name
    pr.payment_amount = payload.payment_amount
    pr.payment_method = payload.payment_method
    pr.payment_date = payload.payment_date
    pr.evidence_complete = payload.evidence_complete

    if pr.status == 'approved' and role != 'operation_head':
        pass
    elif pr.status != 'pending':
        pr.status = 'pending'
        pr.approved_by = None
        pr.approved_at = None
        changes.append('已审批状态被重置（修改后需重新审批）')

    pr.save()

    remark = '更新付款申请信息'
    if changes:
        remark += '；' + '; '.join(changes)
    add_log(app, 'payment_update', user, remark)

    return {'message': '付款申请信息更新成功', 'status': pr.status}


@router.post('/{app_id}/approve')
def approve_payment(request: HttpRequest, app_id: int, remark: str = ''):
    user = request.user
    role = get_user_role(user)

    if role not in ('payment_application', 'operation_head'):
        return 403, {'error': '只有付款申请角色或运营负责人可以审批'}

    try:
        pr = PaymentRequest.objects.get(application_id=app_id)
        app = pr.application
    except PaymentRequest.DoesNotExist:
        return 404, {'error': '付款申请记录不存在'}

    if not pr.payee_name:
        return 400, {'error': '收款方不能为空'}

    if not pr.payment_amount or pr.payment_amount <= 0:
        return 400, {'error': '付款金额不能为空且必须大于0'}

    if not pr.payment_method:
        return 400, {'error': '付款方式不能为空'}

    if not pr.evidence_complete:
        return 400, {'error': '证据不齐全，暂不能审批通过，请确认附件和相关材料'}

    try:
        iv = app.invoice_verification
        if not iv.verified:
            return 400, {'error': '请先完成发票核对，再进行付款审批'}
    except Exception:
        pass

    if pr.payment_amount and abs(float(pr.payment_amount) - float(app.total_amount)) > 0.01:
        return 400, {'error': f'付款金额与结算金额不符（差异 {abs(float(pr.payment_amount) - float(app.total_amount)):.2f} 元）'}

    pr.status = 'approved'
    pr.approved_by = user
    pr.approved_at = datetime.now()
    pr.save()

    add_log(app, 'payment_approve', user, f'付款申请审批通过，金额：{pr.payment_amount}，收款方：{pr.payee_name}')

    return {'message': '付款审批通过', 'status': 'approved'}
