from ninja import Router, Query, File, UploadedFile
from django.http import HttpRequest
from django.db import transaction, IntegrityError
from django.db.models import Q, Count
from datetime import date
import os
import uuid
from django.conf import settings
from settlement.models import (
    SettlementApplication, OperationLog, Attachment,
    UserProfile, STATUS_CHOICES, ROLE_CHOICES,
    SupplierSettlement, InvoiceVerification, PaymentRequest,
    BatchImportDetail,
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


@router.get('/{app_id}')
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

    import_details = BatchImportDetail.objects.filter(application=app).first()
    if import_details:
        batch = import_details.batch
        fail_details = list(
            BatchImportDetail.objects.filter(batch=batch, success=False)
            .values('row_number', 'application_no', 'fail_reason')
        )
        detail['import_info'] = {
            'batch_id': batch.id,
            'import_no': batch.import_no,
            'file_name': batch.file_name,
            'row_number': import_details.row_number,
            'success': import_details.success,
            'fail_reason': import_details.fail_reason,
            'imported_by': batch.imported_by.username if batch.imported_by else None,
            'created_at': batch.created_at,
            'status': batch.status,
            'total_count': batch.total_count,
            'success_count': batch.success_count,
            'fail_count': batch.fail_count,
            'remark': batch.remark,
            'fail_details': fail_details,
        }
    else:
        detail['import_info'] = None

    missing_items = []
    ss_ok = False
    iv_ok = False
    pr_ev_ok = False
    pr_ap_ok = False
    process_ok = False
    process_log_exists = OperationLog.objects.filter(application=app, action='process_complete').exists()
    process_ok = (app.status == 'processed' or process_log_exists)
    if not process_ok:
        missing_items.append('导游主管未办理完成')
    try:
        ss = SupplierSettlement.objects.get(application=app)
        ss_ok = ss.verified
        if not ss_ok:
            missing_items.append('供应商结算未核对')
    except SupplierSettlement.DoesNotExist:
        missing_items.append('供应商结算信息未录入')
    try:
        iv = InvoiceVerification.objects.get(application=app)
        iv_ok = iv.verified
        if not iv_ok:
            missing_items.append('发票未核对')
    except InvoiceVerification.DoesNotExist:
        missing_items.append('发票信息未录入')
    try:
        pr = PaymentRequest.objects.get(application=app)
        pr_ev_ok = pr.evidence_complete
        pr_ap_ok = pr.status == 'approved'
        if not pr_ev_ok:
            missing_items.append('付款申请证据不齐全')
        if not pr_ap_ok:
            missing_items.append('付款申请未审批')
    except PaymentRequest.DoesNotExist:
        missing_items.append('付款申请信息未录入')

    detail['evidence_status'] = {
        'complete': len(missing_items) == 0,
        'missing_items': missing_items,
        'details': {
            'process_complete': process_ok,
            'supplier_verified': ss_ok,
            'invoice_verified': iv_ok,
            'payment_evidence_complete': pr_ev_ok,
            'payment_approved': pr_ap_ok,
        },
    }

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

        elif new_status == 'processed':
            if role != 'guide_supervisor':
                app.audit_remark = f'{user.username} 非导游主管角色尝试标记办理完成，已拦截'
                add_operation_log(app, 'review_blocked', user, '办理完成拦截：非导游主管角色', old_status, old_status)
                app.save()
                return 403, {'error': '只有导游主管可以标记办理完成'}
            if old_status != 'accepted':
                app.audit_remark = (
                    f'{user.username} 尝试办理完成状态不允许（当前={old_status}），'
                    f'仅已接单(accepted)可办理完成，已拦截'
                )
                add_operation_log(app, 'review_blocked', user,
                                 f'办理完成拦截：当前状态{old_status}，仅accepted可办理',
                                 old_status, old_status)
                app.save()
                return 400, {'error': '只有已接单状态可以标记办理完成'}
            if app.guide_supervisor_id and app.guide_supervisor_id != user.id:
                app.audit_remark = f'{user.username} 非当前负责导游主管，尝试办理完成被拦截'
                add_operation_log(app, 'review_blocked', user,
                                 f'办理完成拦截：责任人={app.guide_supervisor.username}，操作人={user.username}',
                                 old_status, old_status)
                app.save()
                return 403, {'error': '只有负责该申请单的导游主管可以办理完成'}
            remark = payload.remark or '材料完整，办理结束'
            audit_text = (
                f'办理完成：导游主管 {user.username} 于 {date.today()} 完成办理，'
                f'责任人为 {user.username}，备注：{remark}'
            )
            app.audit_remark = audit_text
            add_operation_log(app, 'process_complete', user,
                             f'导游主管办理完成：{remark}',
                             old_status, new_status)

        elif new_status == 'approved':
            if role != 'operation_head':
                app.audit_remark = f'{user.username} 非运营负责人角色尝试验收通过，已拦截'
                add_operation_log(app, 'review_blocked', user, '复核拦截：非运营负责人角色尝试复核',
                                 old_status, old_status)
                app.save()
                return 403, {'error': '只有运营负责人可以验收通过'}

            if old_status not in ('processed', 'accepted'):
                audit = (
                    f'复核拦截：当前状态{old_status}不满足验收条件，'
                    f'仅accepted/processed可提交复核，操作人={user.username}'
                )
                app.audit_remark = audit
                add_operation_log(app, 'review_blocked', user, audit, old_status, old_status)
                app.save()
                return 400, {'error': '需要办理完成后才能验收通过'}

            if not app.guide_supervisor:
                app.audit_remark = '复核拦截：导游主管未处理，已拦截'
                add_operation_log(app, 'review_blocked', user, '复核拦截：导游主管未处理',
                                 old_status, old_status)
                app.save()
                return 400, {'error': '导游主管尚未处理，不能验收通过'}

            has_process_complete = OperationLog.objects.filter(
                application=app, action='process_complete'
            ).exists()
            if old_status == 'processed' and not has_process_complete:
                app.audit_remark = '复核拦截：状态为办理完成但缺少 process_complete 操作记录，数据异常'
                add_operation_log(app, 'review_blocked', user, '复核拦截：缺少办理完成操作记录',
                                 old_status, old_status)
                app.save()
                return 400, {'error': '办理记录不完整，缺少导游主管办理完成操作'}

            if old_status == 'accepted' and not has_process_complete:
                app.audit_remark = f'复核拦截：未走办理完成流程，由运营负责人 {user.username} 强制复核前被拦截'
                add_operation_log(app, 'review_blocked', user,
                                 '复核拦截：导游主管尚未点击办理完成，需先完成办理再提交复核',
                                 old_status, old_status)
                app.save()
                return 400, {
                    'error': '请先让导游主管点击"办理完成"，再进行复核验收',
                    'missing_items': ['导游主管办理完成未确认'],
                }

            missing_evidence = []
            try:
                ss = SupplierSettlement.objects.get(application=app)
                if not ss.verified:
                    missing_evidence.append('供应商结算未核对')
            except SupplierSettlement.DoesNotExist:
                missing_evidence.append('供应商结算信息未录入')
            try:
                iv = InvoiceVerification.objects.get(application=app)
                if not iv.verified:
                    missing_evidence.append('发票未核对')
            except InvoiceVerification.DoesNotExist:
                missing_evidence.append('发票信息未录入')
            try:
                pr = PaymentRequest.objects.get(application=app)
                if not pr.evidence_complete:
                    missing_evidence.append('付款申请证据不齐全')
                if pr.status != 'approved':
                    missing_evidence.append('付款申请未审批')
            except PaymentRequest.DoesNotExist:
                missing_evidence.append('付款申请信息未录入')

            if missing_evidence:
                audit_text = (
                    f'复核拦截：运营负责人 {user.username} 于 {date.today()} 尝试验收，'
                    f'证据不完整：{", ".join(missing_evidence)}；办理责任人：{app.guide_supervisor.username}'
                )
                app.audit_remark = audit_text
                add_operation_log(app, 'review_blocked', user, audit_text,
                                 old_status, old_status)
                app.save()
                return 400, {
                    'error': '导游主管办理证据不完整，请先完成以下核对：',
                    'missing_items': missing_evidence,
                }

            app.operation_head = user
            app.audit_remark = (
                f'验收通过：运营负责人 {user.username} 于 {date.today()} 完成复核，'
                f'办理责任人={app.guide_supervisor.username}，备注={payload.remark or "通过"}'
            )
            add_operation_log(app, 'review', user, payload.remark, old_status, new_status)
            add_operation_log(app, 'approve', user,
                             f'运营负责人验收通过，办理人={app.guide_supervisor.username}',
                             old_status, new_status)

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
                    audit = f'批量接单拦截：{user.username} 非导游主管尝试接单 {app.application_no}'
                    app.audit_remark = audit
                    add_operation_log(app, 'review_blocked', user, audit, old_status, old_status)
                    app.save()
                    fail_count += 1
                    failed_items.append({'id': app_id, 'reason': '只有导游主管可以接单'})
                    continue
                if old_status != 'pending':
                    audit = (
                        f'批量接单拦截：{app.application_no} 当前状态{old_status}，'
                        f'仅pending可接单，操作人={user.username}'
                    )
                    app.audit_remark = audit
                    add_operation_log(app, 'review_blocked', user, audit, old_status, old_status)
                    app.save()
                    fail_count += 1
                    failed_items.append({'id': app_id, 'reason': '只有待接单状态可以接单'})
                    continue
                app.guide_supervisor = user
                app.status = 'accepted'
                app.version += 1
                app.audit_remark = f'批量接单成功：导游主管 {user.username} 于 {date.today()} 接单 {app.application_no}'
                add_operation_log(app, 'accept', user, f'批量接单：{payload.remark}', old_status, 'accepted')
                app.save()
                success_count += 1

            elif payload.action == 'process_complete':
                if role != 'guide_supervisor':
                    audit = f'批量办理完成拦截：{user.username} 非导游主管，尝试操作 {app.application_no}'
                    app.audit_remark = audit
                    add_operation_log(app, 'review_blocked', user, audit, old_status, old_status)
                    app.save()
                    fail_count += 1
                    failed_items.append({'id': app_id, 'reason': '只有导游主管可以办理完成'})
                    continue
                if old_status != 'accepted':
                    audit = (
                        f'批量办理完成拦截：{app.application_no} 当前状态{old_status}，'
                        f'仅accepted可办理完成，操作人={user.username}'
                    )
                    app.audit_remark = audit
                    add_operation_log(app, 'review_blocked', user, audit, old_status, old_status)
                    app.save()
                    fail_count += 1
                    failed_items.append({'id': app_id, 'reason': '只有已接单状态可以办理完成'})
                    continue
                if app.guide_supervisor_id and app.guide_supervisor_id != user.id:
                    audit = (
                        f'批量办理完成拦截：责任人={app.guide_supervisor.username}，'
                        f'操作人={user.username}，不匹配'
                    )
                    app.audit_remark = audit
                    add_operation_log(app, 'review_blocked', user, audit, old_status, old_status)
                    app.save()
                    fail_count += 1
                    failed_items.append({'id': app_id, 'reason': '只有负责该单的导游主管可以办理完成'})
                    continue
                remark = payload.remark or '材料完整，批量办理完成'
                audit = (
                    f'批量办理完成成功：导游主管 {user.username} 于 {date.today()} 完成办理，'
                    f'责任人为 {app.guide_supervisor.username if app.guide_supervisor else user.username}，'
                    f'备注：{remark}'
                )
                app.audit_remark = audit
                app.status = 'processed'
                app.version += 1
                add_operation_log(app, 'process_complete', user,
                                 f'批量办理完成：{remark}', old_status, 'processed')
                app.save()
                success_count += 1

            elif payload.action == 'approve':
                add_operation_log(app, 'batch_review', user,
                             f'批量复核操作：remark={payload.remark}，目标审批人={user.username}',
                             old_status, old_status)

                if role != 'operation_head':
                    audit = f'批量复核拦截：{user.username} 非运营负责人尝试批量验收通过 {app.application_no}，已拦截'
                    app.audit_remark = audit
                    add_operation_log(app, 'review_blocked', user, audit, old_status, old_status)
                    app.save()
                    fail_count += 1
                    failed_items.append({
                        'id': app_id,
                        'reason': '只有运营负责人可以验收通过',
                        'error': '只有运营负责人可以验收通过',
                    })
                    continue

                if old_status not in ('accepted', 'processed'):
                    audit = (
                        f'批量复核拦截：{app.application_no} 当前状态{old_status}不满足验收条件，'
                        f'仅accepted/processed可提交复核，操作人={user.username}'
                    )
                    app.audit_remark = audit
                    add_operation_log(app, 'review_blocked', user, audit, old_status, old_status)
                    app.save()
                    fail_count += 1
                    failed_items.append({
                        'id': app_id,
                        'reason': f'当前状态{old_status}不满足验收条件',
                        'error': f'当前状态{old_status}不满足验收条件',
                        'missing_items': [f'状态不满足：{old_status}，需为accepted或processed'],
                    })
                    continue

                if not app.guide_supervisor:
                    audit = f'批量复核拦截：{app.application_no} 导游主管未处理，责任人缺失'
                    app.audit_remark = audit
                    add_operation_log(app, 'review_blocked', user, audit, old_status, old_status)
                    app.save()
                    fail_count += 1
                    failed_items.append({
                        'id': app_id,
                        'reason': '导游主管未处理，无法批量验收',
                        'error': '导游主管未处理，无法批量验收',
                        'missing_items': ['导游主管未处理'],
                    })
                    continue

                has_process_complete = OperationLog.objects.filter(
                    application=app, action='process_complete'
                ).exists()
                if not has_process_complete:
                    audit = (
                        f'批量复核拦截：{app.application_no} 未走办理完成流程，'
                        f'办理责任人={app.guide_supervisor.username}，'
                        f'批量审批人={user.username}'
                    )
                    app.audit_remark = audit
                    add_operation_log(app, 'review_blocked', user, audit, old_status, old_status)
                    app.save()
                    fail_count += 1
                    failed_items.append({
                        'id': app_id,
                        'reason': '导游主管尚未点击办理完成',
                        'error': '导游主管尚未点击办理完成',
                        'missing_items': ['导游主管办理完成未确认'],
                    })
                    continue

                missing_evidence = []
                try:
                    ss = SupplierSettlement.objects.get(application=app)
                    if not ss.verified:
                        missing_evidence.append('供应商结算未核对')
                except SupplierSettlement.DoesNotExist:
                    missing_evidence.append('供应商结算未录入')
                try:
                    iv = InvoiceVerification.objects.get(application=app)
                    if not iv.verified:
                        missing_evidence.append('发票未核对')
                except InvoiceVerification.DoesNotExist:
                    missing_evidence.append('发票未录入')
                try:
                    pr = PaymentRequest.objects.get(application=app)
                    if not pr.evidence_complete:
                        missing_evidence.append('证据不齐全')
                    if pr.status != 'approved':
                        missing_evidence.append('付款未审批')
                except PaymentRequest.DoesNotExist:
                    missing_evidence.append('付款未录入')

                if missing_evidence:
                    audit = (
                        f'批量复核拦截：{app.application_no} 证据不完整，缺失项={missing_evidence}；'
                        f'办理责任人={app.guide_supervisor.username}；'
                        f'批量审批人={user.username}'
                    )
                    app.audit_remark = audit
                    add_operation_log(app, 'review_blocked', user, audit, old_status, old_status)
                    app.save()
                    fail_count += 1
                    failed_items.append({
                        'id': app_id,
                        'reason': f'证据不完整：{", ".join(missing_evidence)}',
                        'error': f'证据不完整：{", ".join(missing_evidence)}',
                        'missing_items': missing_evidence,
                    })
                    continue

                remark = payload.remark or '批量通过'
                app.operation_head = user
                app.audit_remark = (
                    f'批量验收通过：运营负责人 {user.username} 于 {date.today()} 完成复核，'
                    f'办理责任人={app.guide_supervisor.username}，备注={remark}'
                )
                app.status = 'approved'
                app.version += 1
                add_operation_log(app, 'review', user, f'批量复核：{remark}', old_status, 'approved')
                add_operation_log(app, 'approve', user,
                                 f'批量验收通过，办理人={app.guide_supervisor.username}', old_status, 'approved')
                app.save()
                success_count += 1

            elif payload.action == 'mark_missing':
                if role != 'guide_supervisor':
                    audit = f'批量标记缺材料拦截：{user.username} 非导游主管，尝试操作 {app.application_no}'
                    app.audit_remark = audit
                    add_operation_log(app, 'review_blocked', user, audit, old_status, old_status)
                    app.save()
                    fail_count += 1
                    failed_items.append({'id': app_id, 'reason': '只有导游主管可以标记缺材料'})
                    continue
                remark = payload.remark or '批量标记缺材料'
                app.status = 'material_missing'
                app.version += 1
                app.audit_remark = f'批量标记缺材料：导游主管 {user.username} 标记 {app.application_no} 缺材料'
                add_operation_log(app, 'material_missing', user, f'批量标记缺材料：{remark}', old_status, 'material_missing')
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


@router.get('/{app_id}/attachments')
def list_attachments(request: HttpRequest, app_id: int):
    try:
        app = SettlementApplication.objects.get(id=app_id)
    except SettlementApplication.DoesNotExist:
        return 404, []

    result = []
    for att in app.attachments.all():
        result.append({
            'id': att.id,
            'file_name': att.file_name,
            'file_size': att.file_size,
            'file_type': att.file_type,
            'uploaded_by': att.uploaded_by.username if att.uploaded_by else None,
            'created_at': att.created_at,
        })
    return result


@router.post('/{app_id}/attachments')
def upload_attachment(request: HttpRequest, app_id: int, file: UploadedFile = File(...)):
    user = request.user
    role = get_user_role(user)
    if not role:
        return 401, {'error': '请先登录'}

    try:
        app = SettlementApplication.objects.get(id=app_id)
    except SettlementApplication.DoesNotExist:
        return 404, {'error': '申请单不存在'}

    if app.status == 'approved':
        return 400, {'error': '申请单已验收通过，不可上传附件'}

    upload_dir = os.path.join(settings.MEDIA_ROOT, 'attachments', str(app_id))
    os.makedirs(upload_dir, exist_ok=True)

    ext = os.path.splitext(file.name)[1] or ''
    safe_name = f'{uuid.uuid4().hex}{ext}'
    file_path = os.path.join(upload_dir, safe_name)

    try:
        with open(file_path, 'wb+') as f:
            for chunk in file.chunks():
                f.write(chunk)
    except Exception as e:
        return 500, {'error': f'文件保存失败: {str(e)}'}

    att = Attachment.objects.create(
        application=app,
        file_name=file.name,
        file_path=file_path,
        file_size=file.size,
        file_type=file.content_type or '',
        uploaded_by=user,
    )

    add_operation_log(app, 'attachment_upload', user, f'上传附件：{file.name}（{att.file_size // 1024}KB）')

    return {
        'id': att.id,
        'file_name': att.file_name,
        'file_size': att.file_size,
        'file_type': att.file_type,
        'uploaded_by': att.uploaded_by.username if att.uploaded_by else None,
        'created_at': att.created_at,
    }


@router.delete('/{app_id}/attachments/{att_id}')
def delete_attachment(request: HttpRequest, app_id: int, att_id: int):
    user = request.user
    role = get_user_role(user)
    if not role:
        return 401, {'error': '请先登录'}

    try:
        app = SettlementApplication.objects.get(id=app_id)
        att = Attachment.objects.get(id=att_id, application_id=app_id)
    except SettlementApplication.DoesNotExist:
        return 404, {'error': '申请单不存在'}
    except Attachment.DoesNotExist:
        return 404, {'error': '附件不存在'}

    if app.status == 'approved':
        return 400, {'error': '申请单已验收通过，不可删除附件'}

    if role not in ('operation_head',) and att.uploaded_by_id != user.id:
        return 403, {'error': '只有上传人或运营负责人可以删除附件'}

    try:
        if os.path.exists(att.file_path):
            os.remove(att.file_path)
    except Exception:
        pass

    file_name = att.file_name
    att.delete()

    add_operation_log(app, 'update', user, f'删除附件：{file_name}')

    return {'message': '删除成功'}
