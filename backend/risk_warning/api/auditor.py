from django.utils import timezone
from django.db.models import Q
from ninja import Router
from typing import List, Optional
from ..models import (
    RiskWarning, Attachment, ProcessingRecord, AuditNote, ExceptionReason,
    STATUS_PENDING_DISPATCH, STATUS_PROCESSING, STATUS_CLOSED,
    QUEUE_CUSTOMER_OPS, QUEUE_RISK_CONTROL, QUEUE_FUNDS_MANAGER,
    ROLE_REGISTRAR, ROLE_AUDITOR, ROLE_REVIEWER,
    EXCEPTION_MATERIAL_MISSING, EXCEPTION_OVERDUE, EXCEPTION_RETURNED, EXCEPTION_STATUS_CONFLICT,
)
from ..schemas import (
    RiskWarningSchema, RiskWarningDetailSchema,
    DispatchSchema, ProcessSchema, ReturnSchema,
    AuditNoteCreateSchema, ExceptionReasonCreateSchema,
    RoleInfoSchema,
)
from .common import (
    serialize_risk_warning, serialize_detail,
    add_processing_record, check_overdue,
    ROLE_NAMES, USER_NAMES,
)

router = Router(tags=['审核主管接口'])

ROLE = ROLE_AUDITOR
ROLE_NAME = ROLE_NAMES[ROLE]
USER_NAME = USER_NAMES[ROLE]


@router.get('/role-info')
def get_role_info(request):
    return {
        'role': ROLE,
        'role_name': ROLE_NAME,
        'name': USER_NAME,
    }


@router.get('/statistics')
def get_statistics(request):
    check_overdue()
    base_qs = RiskWarning.objects.filter(status__in=[STATUS_PENDING_DISPATCH, STATUS_PROCESSING])
    return {
        'total_pending': base_qs.filter(status=STATUS_PENDING_DISPATCH).count(),
        'total_processing': base_qs.filter(status=STATUS_PROCESSING).count(),
        'customer_ops': base_qs.filter(current_queue=QUEUE_CUSTOMER_OPS).count(),
        'risk_control': base_qs.filter(current_queue=QUEUE_RISK_CONTROL).count(),
        'funds_manager': base_qs.filter(current_queue=QUEUE_FUNDS_MANAGER).count(),
        'overdue': base_qs.filter(is_overdue=True).count(),
        'material_missing': base_qs.filter(has_material_missing=True).count(),
        'status_conflict': base_qs.filter(has_status_conflict=True).count(),
        'today_closed': RiskWarning.objects.filter(
            status=STATUS_CLOSED,
            closed_at__date=timezone.now().date(),
        ).count(),
    }


@router.get('/risk-warnings')
def list_risk_warnings(
    request,
    status: Optional[str] = None,
    queue: Optional[str] = None,
    keyword: Optional[str] = None,
    has_exception: Optional[bool] = None,
    is_overdue: Optional[bool] = None,
):
    check_overdue()
    qs = RiskWarning.objects.filter(status__in=[STATUS_PENDING_DISPATCH, STATUS_PROCESSING])
    if status:
        qs = qs.filter(status=status)
    if queue:
        qs = qs.filter(current_queue=queue)
    if keyword:
        qs = qs.filter(warning_no__icontains=keyword) | qs.filter(customer_name__icontains=keyword)
    if has_exception:
        qs = qs.filter(
            Q(has_material_missing=True)
            | Q(has_status_conflict=True)
            | Q(is_overdue=True)
            | Q(is_returned=True)
        )
    if is_overdue is not None:
        qs = qs.filter(is_overdue=is_overdue)
    return [serialize_risk_warning(w) for w in qs]


@router.get('/risk-warnings/{warning_id}')
def get_risk_warning(request, warning_id: int):
    w = RiskWarning.objects.get(id=warning_id)
    return serialize_detail(w)


@router.post('/risk-warnings/{warning_id}/dispatch')
def dispatch_risk_warning(request, warning_id: int, payload: DispatchSchema):
    w = RiskWarning.objects.get(id=warning_id)
    if w.status == STATUS_CLOSED:
        return {'error': '已关闭的预警单不可派发'}, 400

    old_status = w.status
    old_queue = w.current_queue

    w.status = STATUS_PROCESSING
    w.current_queue = payload.queue
    w.save()

    add_processing_record(
        risk_warning=w,
        action='派发',
        operator_role=ROLE,
        operator_name=USER_NAME,
        comment=payload.comment,
        from_status=old_status,
        to_status=STATUS_PROCESSING,
        from_queue=old_queue,
        to_queue=payload.queue,
    )

    return serialize_detail(w)


@router.post('/risk-warnings/{warning_id}/process')
def process_risk_warning(request, warning_id: int, payload: ProcessSchema):
    w = RiskWarning.objects.get(id=warning_id)
    if w.status == STATUS_CLOSED:
        return {'error': '已关闭的预警单不可处理'}, 400

    old_status = w.status
    old_queue = w.current_queue

    if payload.action == 'approve':
        if w.current_queue == QUEUE_RISK_CONTROL:
            w.current_queue = QUEUE_FUNDS_MANAGER
        elif w.current_queue == QUEUE_FUNDS_MANAGER:
            pass
    elif payload.action == 'transfer':
        if payload.target_queue:
            w.current_queue = payload.target_queue

    if payload.target_status:
        w.status = payload.target_status

    if payload.resolved_exception_ids:
        ExceptionReason.objects.filter(
            id__in=payload.resolved_exception_ids,
            risk_warning=w,
        ).update(resolved=True, resolved_at=timezone.now())

    w.save()

    action_map = {
        'approve': '审核通过',
        'transfer': '转办',
        'verify': '核验通过',
    }

    add_processing_record(
        risk_warning=w,
        action=action_map.get(payload.action, '处理'),
        operator_role=ROLE,
        operator_name=USER_NAME,
        comment=payload.comment,
        from_status=old_status,
        to_status=w.status,
        from_queue=old_queue,
        to_queue=w.current_queue,
    )

    return serialize_detail(w)


@router.post('/risk-warnings/{warning_id}/return')
def return_risk_warning(request, warning_id: int, payload: ReturnSchema):
    w = RiskWarning.objects.get(id=warning_id)
    if w.status == STATUS_CLOSED:
        return {'error': '已关闭的预警单不可退回'}, 400

    old_status = w.status
    old_queue = w.current_queue

    w.status = STATUS_PENDING_DISPATCH
    w.current_queue = QUEUE_CUSTOMER_OPS
    w.is_returned = True
    w.has_material_missing = True
    w.exception_reason = payload.reason
    w.save()

    ExceptionReason.objects.create(
        risk_warning=w,
        reason_type=EXCEPTION_RETURNED,
        description=payload.reason,
        created_by_role=ROLE,
        created_by_name=USER_NAME,
    )

    add_processing_record(
        risk_warning=w,
        action='退回补正',
        operator_role=ROLE,
        operator_name=USER_NAME,
        comment=f'退回原因：{payload.reason}；{payload.comment}',
        from_status=old_status,
        to_status=STATUS_PENDING_DISPATCH,
        from_queue=old_queue,
        to_queue=QUEUE_CUSTOMER_OPS,
    )

    return serialize_detail(w)


@router.post('/risk-warnings/{warning_id}/audit-notes')
def add_audit_note(request, warning_id: int, payload: AuditNoteCreateSchema):
    w = RiskWarning.objects.get(id=warning_id)
    note = AuditNote.objects.create(
        risk_warning=w,
        note=payload.note,
        author_role=ROLE,
        author_name=USER_NAME,
    )
    return {
        'id': note.id,
        'note': note.note,
        'author_role': note.author_role,
        'author_name': note.author_name,
        'created_at': note.created_at,
    }


@router.post('/risk-warnings/{warning_id}/exceptions')
def add_exception_reason(request, warning_id: int, payload: ExceptionReasonCreateSchema):
    w = RiskWarning.objects.get(id=warning_id)
    er = ExceptionReason.objects.create(
        risk_warning=w,
        reason_type=payload.reason_type,
        description=payload.description,
        created_by_role=ROLE,
        created_by_name=USER_NAME,
    )

    if payload.reason_type == EXCEPTION_MATERIAL_MISSING:
        w.has_material_missing = True
    elif payload.reason_type == EXCEPTION_STATUS_CONFLICT:
        w.has_status_conflict = True
    elif payload.reason_type == EXCEPTION_OVERDUE:
        w.is_overdue = True
    w.save()

    return {
        'id': er.id,
        'reason_type': er.reason_type,
        'description': er.description,
        'resolved': er.resolved,
        'resolved_at': er.resolved_at,
        'created_by_role': er.created_by_role,
        'created_by_name': er.created_by_name,
        'created_at': er.created_at,
    }
