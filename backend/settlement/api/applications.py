from ninja import Router, Query
from django.http import HttpRequest
from django.db import transaction, IntegrityError
from django.db.models import Q, Count
from datetime import date
from settlement.models import (
    SettlementApplication, OperationLog, Attachment,
    UserProfile, STATUS_CHOICES, ROLE_CHOICES,
    SupplierSettlement, InvoiceVerification, PaymentRequest
)
from settlement.schemas import (
    SettlementApplicationIn, SettlementApplicationOut,
    SettlementApplicationDetail, SettlementListResponse,
    StatusUpdateSchema, BatchOperationSchema, BatchOperationResult,
    OperationLogSchema, AttachmentSchema,
    SupplierSettlementSchema, InvoiceVerificationSchema, PaymentRequestSchema,
)

router = Router()

STATUS_DISPLAY = dict(STATUS_CHOICES)
ROLE_DISPLAY = dict(ROLE_CHOICES)


def get_user_role(user):
    if not user.is_authenticated:
        return ''
    profile = UserProfile.objects.filter(user=user).first()
    return profile.role if profile else ''


def add_operation_log(application, action, operator, remark='', old_status='', new_status=''):
    role = get_user_role(operator) if operator and operator.is_authenticated else ''
    OperationLog.objects.create(
        application=application,
        action=action,
        operator=operator if operator and operator.is_authenticated else None,
        operator_role=role,
        remark=remark,
        old_status=old_status,
        new_status=new_status if new_status else application.status,
    )


def app_to_out(app):
    return SettlementApplicationOut(
        id=app.id,
        application_no=app.application_no,
        supplier_name=app.supplier_name,
        travel_group_no=app.travel_group_no,
        total_amount=float(app.total_amount),
        currency=app.currency,
        settlement_type=app.settlement_type,
        status=app.status,
        status_display=STATUS_DISPLAY.get(app.status, app.status),
        remark=app.remark,
        audit_remark=app.audit_remark,
        created_by=app.created_by.username if app.created_by else None,
        guide_supervisor=app.guide_supervisor.username if app.guide_supervisor else None,
        operation_head=app.operation_head.username if app.operation_head else None,
        created_at=app.created_at,
        updated_at=app.updated_at,
        due_date=app.due_date,
        version=app.version,
        is_overdue=app.is_overdue,
        has_concurrency_conflict=app.has_concurrency_conflict,
    )


def check_overdue(app):
    if app.due_date and app.status not in ('approved',) and app.due_date < date.today():
        if not app.is_overdue:
            app.is_overdue = True
            add_operation_log(app, 'overdue', None, '系统检测到逾期')
            app.save()
    return app


@router.get('', response=SettlementListResponse)
def list_applications(
    request: HttpRequest,
    page: int = 1,
    page_size: int = 20,
    status: str = '',
    keyword: str = '',
    supplier_name: str = '',
    settlement_type: str = '',
    is_overdue: str = '',
    has_supplement: str = '',
    sort_by: str = '-created_at',
):
    query = SettlementApplication.objects.all()

    if status:
        query = query.filter(status=status)
    if keyword:
        query = query.filter(
            Q(application_no__icontains=keyword) |
            Q(travel_group_no__icontains=keyword) |
            Q(supplier_name__icontains=keyword)
        )
    if supplier_name:
        query = query.filter(supplier_name__icontains=supplier_name)
    if settlement_type:
        query = query.filter(settlement_type=settlement_type)
    if is_overdue == 'true':
        query = query.filter(is_overdue=True)
    elif is_overdue == 'false':
        query = query.filter(is_overdue=False)

    total = query.count()

    if sort_by.startswith('-'):
        query = query.order_by(sort_by)
    else:
        query = query.order_by(sort_by)

    start = (page - 1) * page_size
    end = start + page_size
    items = query[start:end]

    out_items = []
    for app in items:
        check_overdue(app)
        out_items.append(app_to_out(app))

    stats_qs = SettlementApplication.objects.values('status').annotate(count=Count('id'))
    stats = {item['status']: item['count'] for item in stats_qs}
    stats['total'] = SettlementApplication.objects.count()
    stats['overdue'] = SettlementApplication.objects.filter(is_overdue=True).count()
    stats['material_missing'] = SettlementApplication.objects.filter(status='material_missing').count()

    return SettlementListResponse(
        items=out_items,
        total=total,
        page=page,
        page_size=page_size,
        stats=stats,
    )


@router.get('/{app_id}', response=SettlementApplicationDetail)
def get_application(request: HttpRequest, app_id: int):
    try:
        app = SettlementApplication.objects.get(id=app_id)
    except SettlementApplication.DoesNotExist:
        return 404, None

    check_overdue(app)
    detail = app_to_out(app)
    detail = dict(detail)

    try:
        ss = SupplierSettlement.objects.get(application=app)
        detail['supplier_settlement'] = {
            'id': ss.id,
            'supplier_contact': ss.supplier_contact,
            'supplier_phone': ss.supplier_phone,
            'bank_name': ss.bank_name,
            'bank_account': ss.bank_account,
            'contract_no': ss.contract_no,
            'settlement_items': ss.settlement_items,
            'verified': ss.verified,
            'verified_by': ss.verified_by.username if ss.verified_by else None,
            'verified_at': ss.verified_at,
        }
    except SupplierSettlement.DoesNotExist:
        detail['supplier_settlement'] = None

    try:
        iv = InvoiceVerification.objects.get(application=app)
        detail['invoice_verification'] = {
            'id': iv.id,
            'invoice_no': iv.invoice_no,
            'invoice_amount': float(iv.invoice_amount) if iv.invoice_amount else None,
            'invoice_date': iv.invoice_date,
            'invoice_type': iv.invoice_type,
            'verified': iv.verified,
            'verified_by': iv.verified_by.username if iv.verified_by else None,
            'verified_at': iv.verified_at,
            'mismatch_reason': iv.mismatch_reason,
        }
    except InvoiceVerification.DoesNotExist:
        detail['invoice_verification'] = None

    try:
        pr = PaymentRequest.objects.get(application=app)
        detail['payment_request'] = {
            'id': pr.id,
            'request_no': pr.request_no,
            'payee_name': pr.payee_name,
            'payment_amount': float(pr.payment_amount) if pr.payment_amount else None,
            'payment_method': pr.payment_method,
            'payment_date': pr.payment_date,
            'status': pr.status,
            'evidence_complete': pr.evidence_complete,
            'approved_by': pr.approved_by.username if pr.approved_by else None,
            'approved_at': pr.approved_at,
        }
    except PaymentRequest.DoesNotExist:
        detail['payment_request'] = None

    detail['attachments'] = [
        {
            'id': att.id,
            'file_name': att.file_name,
            'file_size': att.file_size,
            'file_type': att.file_type,
            'uploaded_by': att.uploaded_by.username if att.uploaded_by else None,
            'created_at': att.created_at,
        }
        for att in app.attachments.all()
    ]

    detail['operation_logs'] = [
        {
            'id': log.id,
            'action': log.action,
            'action_display': dict(OperationLog.ACTION_CHOICES).get(log.action, log.action),
            'operator': log.operator.username if log.operator else None,
            'operator_role': ROLE_DISPLAY.get(log.operator_role, log.operator_role),
            'remark': log.remark,
            'old_status': STATUS_DISPLAY.get(log.old_status, log.old_status),
            'new_status': STATUS_DISPLAY.get(log.new_status, log.new_status),
            'created_at': log.created_at,
        }
        for log in app.operation_logs.all().order_by('-created_at')
    ]

    return detail


@router.post('', response=SettlementApplicationOut)
def create_application(request: HttpRequest, payload: SettlementApplicationIn):
    user = request.user
    role = get_user_role(user)

    if not role:
        return 403, None

    try:
        with transaction.atomic():
            app = SettlementApplication.objects.create(
                application_no=payload.application_no,
                supplier_name=payload.supplier_name,
                travel_group_no=payload.travel_group_no,
                total_amount=payload.total_amount,
                currency=payload.currency,
                settlement_type=payload.settlement_type,
                status='pending',
                remark=payload.remark,
                created_by=user,
                due_date=payload.due_date,
            )
            SupplierSettlement.objects.create(application=app)
            InvoiceVerification.objects.create(application=app)
            PaymentRequest.objects.create(application=app)

            add_operation_log(app, 'create', user, '创建结算申请单', new_status='pending')
    except IntegrityError:
        return 400, {'error': '申请单号已存在'}

    return app_to_out(app)


@router.put('/{app_id}/status', response=SettlementApplicationOut)
def update_status(request: HttpRequest, app_id: int, payload: StatusUpdateSchema):
    user = request.user
    role = get_user_role(user)

    if not role:
        return 401, None

    try:
        app = SettlementApplication.objects.get(id=app_id)
    except SettlementApplication.DoesNotExist:
        return 404, None

    if app.version != payload.version:
        app.has_concurrency_conflict = True
        add_operation_log(app, 'concurrency_conflict', user, f'并发冲突：当前版本{app.version}，请求版本{payload.version}')
        app.save()
        return 409, {'error': '并发冲突，数据已被他人修改，请刷新后重试'}

    old_status = app.status
    new_status = payload.status

    with transaction.atomic():
        if new_status == 'accepted':
            if role != 'guide_supervisor':
                app.audit_remark = f'{user.username} 非导游主管角色尝试接单，已拦截'
                add_operation_log(app, 'concurrency_conflict', user, '权限异常：非导游主管尝试接单')
                app.save()
                return 403, {'error': '只有导游主管可以接单'}
            if old_status != 'pending':
                return 400, {'error': '只有待接单状态可以接单'}
            app.guide_supervisor = user
            add_operation_log(app, 'accept', user, payload.remark, old_status, new_status)

        elif new_status == 'material_missing':
            if role != 'guide_supervisor':
                return 403, {'error': '只有导游主管可以标记缺材料'}
            if old_status not in ('accepted', 'pending'):
                return 400, {'error': '当前状态不能标记缺材料'}
            add_operation_log(app, 'material_missing', user, payload.remark, old_status, new_status)

        elif new_status == 'returned':
            if role != 'guide_supervisor':
                return 403, {'error': '只有导游主管可以退回'}
            add_operation_log(app, 'return', user, payload.remark, old_status, new_status)

        elif new_status == 'approved':
            if role != 'operation_head':
                app.audit_remark = f'{user.username} 非运营负责人角色尝试验收通过，已拦截'
                add_operation_log(app, 'concurrency_conflict', user, '权限异常：非运营负责人尝试复核')
                app.save()
                return 403, {'error': '只有运营负责人可以验收通过'}
            if old_status != 'accepted':
                return 400, {'error': '只有已接单状态可以验收通过'}
            if not app.guide_supervisor:
                app.audit_remark = '尝试验收通过但导游主管未处理，已拦截'
                add_operation_log(app, 'concurrency_conflict', user, '流程异常：导游主管未处理即尝试复核')
                app.save()
                return 400, {'error': '导游主管尚未处理，不能验收通过'}
            app.operation_head = user
            add_operation_log(app, 'review', user, payload.remark, old_status, new_status)
            add_operation_log(app, 'approve', user, '运营负责人验收通过', old_status, new_status)

        elif new_status == 'pending':
            if role == 'guide_supervisor' and old_status == 'material_missing':
                add_operation_log(app, 'supplement', user, f'补正材料：{payload.remark}', old_status, new_status)
            elif role == 'operation_specialist':
                add_operation_log(app, 'update', user, payload.remark, old_status, new_status)
            else:
                return 403, {'error': '权限不足'}

        app.status = new_status
        app.version += 1
        app.has_concurrency_conflict = False
        app.save()

    return app_to_out(app)


@router.post('/batch', response=BatchOperationResult)
def batch_operation(request: HttpRequest, payload: BatchOperationSchema):
    user = request.user
    role = get_user_role(user)

    if not role:
        return 401, None

    success_count = 0
    fail_count = 0
    failed_items = []

    for app_id in payload.ids:
        try:
            app = SettlementApplication.objects.get(id=app_id)
            old_status = app.status

            if payload.action == 'accept':
                if role != 'guide_supervisor':
                    fail_count += 1
                    failed_items.append({'id': app_id, 'reason': '只有导游主管可以接单'})
                    continue
                if old_status != 'pending':
                    fail_count += 1
                    failed_items.append({'id': app_id, 'reason': '只有待接单状态可以接单'})
                    continue
                app.guide_supervisor = user
                app.status = 'accepted'
                app.version += 1
                add_operation_log(app, 'accept', user, f'批量接单：{payload.remark}', old_status, 'accepted')
                app.save()
                success_count += 1

            elif payload.action == 'approve':
                if role != 'operation_head':
                    fail_count += 1
                    failed_items.append({'id': app_id, 'reason': '只有运营负责人可以验收通过'})
                    continue
                if old_status != 'accepted' or not app.guide_supervisor:
                    fail_count += 1
                    failed_items.append({'id': app_id, 'reason': '状态不满足验收通过条件'})
                    continue
                app.operation_head = user
                app.status = 'approved'
                app.version += 1
                add_operation_log(app, 'review', user, f'批量复核：{payload.remark}', old_status, 'approved')
                app.save()
                success_count += 1

            elif payload.action == 'mark_missing':
                if role != 'guide_supervisor':
                    fail_count += 1
                    failed_items.append({'id': app_id, 'reason': '只有导游主管可以标记缺材料'})
                    continue
                app.status = 'material_missing'
                app.version += 1
                add_operation_log(app, 'material_missing', user, f'批量标记缺材料：{payload.remark}', old_status, 'material_missing')
                app.save()
                success_count += 1

            else:
                fail_count += 1
                failed_items.append({'id': app_id, 'reason': '不支持的操作'})

        except SettlementApplication.DoesNotExist:
            fail_count += 1
            failed_items.append({'id': app_id, 'reason': '申请单不存在'})

    return BatchOperationResult(
        success_count=success_count,
        fail_count=fail_count,
        failed_items=failed_items,
    )


@router.get('/{app_id}/logs')
def get_operation_logs(request: HttpRequest, app_id: int):
    try:
        app = SettlementApplication.objects.get(id=app_id)
    except SettlementApplication.DoesNotExist:
        return 404, []

    logs = app.operation_logs.all().order_by('-created_at')
    result = []
    action_choices = dict(OperationLog.ACTION_CHOICES)
    for log in logs:
        result.append({
            'id': log.id,
            'action': log.action,
            'action_display': action_choices.get(log.action, log.action),
            'operator': log.operator.username if log.operator else None,
            'operator_role': ROLE_DISPLAY.get(log.operator_role, log.operator_role),
            'remark': log.remark,
            'old_status': STATUS_DISPLAY.get(log.old_status, log.old_status),
            'new_status': STATUS_DISPLAY.get(log.new_status, log.new_status),
            'created_at': log.created_at,
        })
    return result


@router.get('/stats')
def get_statistics(request: HttpRequest):
    total = SettlementApplication.objects.count()
    by_status = SettlementApplication.objects.values('status').annotate(count=Count('id'))
    overdue = SettlementApplication.objects.filter(is_overdue=True).count()
    material_missing = SettlementApplication.objects.filter(status='material_missing').count()

    status_stats = {s: 0 for s, _ in STATUS_CHOICES}
    for item in by_status:
        status_stats[item['status']] = item['count']

    return {
        'total': total,
        'overdue': overdue,
        'material_missing': material_missing,
        'by_status': {
            STATUS_DISPLAY.get(k, k): v for k, v in status_stats.items()
        },
    }


@router.get('/status-options')
def get_status_options(request: HttpRequest):
    return [{'value': k, 'label': v} for k, v in STATUS_CHOICES]


@router.get('/types')
def get_settlement_types(request: HttpRequest):
    return [
        {'value': '地接费', 'label': '地接费'},
        {'value': '住宿费', 'label': '住宿费'},
        {'value': '餐饮费', 'label': '餐饮费'},
        {'value': '交通费', 'label': '交通费'},
        {'value': '门票费', 'label': '门票费'},
        {'value': '导游服务费', 'label': '导游服务费'},
        {'value': '综合服务费', 'label': '综合服务费'},
    ]
