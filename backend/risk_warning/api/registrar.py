from django.utils import timezone
from ninja import Router, Query
from typing import List, Optional
from ..models import (
    RiskWarning, Attachment, ProcessingRecord, AuditNote, ExceptionReason,
    STATUS_PENDING_DISPATCH, STATUS_PROCESSING, STATUS_CLOSED,
    QUEUE_CUSTOMER_OPS, QUEUE_RISK_CONTROL, QUEUE_FUNDS_MANAGER,
    ROLE_REGISTRAR, ROLE_AUDITOR, ROLE_REVIEWER,
    SOURCE_MANUAL, SOURCE_CUSTOMER_OPS,
    EXCEPTION_MATERIAL_MISSING, EXCEPTION_RETURNED,
)
from ..schemas import (
    RiskWarningSchema, RiskWarningDetailSchema,
    RiskWarningCreateSchema, RiskWarningUpdateSchema,
    RoleInfoSchema, StatusCountSchema, QueueCountSchema,
    AuditNoteCreateSchema,
)
from .common import (
    serialize_risk_warning, serialize_detail,
    add_processing_record, check_overdue,
    ROLE_NAMES, USER_NAMES,
)

router = Router(tags=['登记员接口'])

ROLE = ROLE_REGISTRAR
ROLE_NAME = ROLE_NAMES[ROLE]
USER_NAME = USER_NAMES[ROLE]


@router.get('/role-info', response=RoleInfoSchema)
def get_role_info(request):
    return {
        'role': ROLE,
        'role_name': ROLE_NAME,
        'name': USER_NAME,
    }


@router.get('/statistics')
def get_statistics(request):
    check_overdue()
    base_qs = RiskWarning.objects.filter(created_by_role=ROLE)
    return {
        'total': base_qs.count(),
        'pending_dispatch': base_qs.filter(status=STATUS_PENDING_DISPATCH).count(),
        'processing': base_qs.filter(status=STATUS_PROCESSING).count(),
        'closed': base_qs.filter(status=STATUS_CLOSED).count(),
        'returned': base_qs.filter(is_returned=True, status=STATUS_PENDING_DISPATCH).count(),
        'overdue': base_qs.filter(is_overdue=True).count(),
    }


@router.get('/risk-warnings')
def list_risk_warnings(
    request,
    status: Optional[str] = None,
    queue: Optional[str] = None,
    keyword: Optional[str] = None,
    is_returned: Optional[bool] = None,
    is_overdue: Optional[bool] = None,
):
    check_overdue()
    qs = RiskWarning.objects.filter(created_by_role=ROLE)
    if status:
        qs = qs.filter(status=status)
    if queue:
        qs = qs.filter(current_queue=queue)
    if keyword:
        qs = qs.filter(warning_no__icontains=keyword) | qs.filter(customer_name__icontains=keyword)
    if is_returned is not None:
        qs = qs.filter(is_returned=is_returned)
    if is_overdue is not None:
        qs = qs.filter(is_overdue=is_overdue)
    return [serialize_risk_warning(w) for w in qs]


@router.get('/risk-warnings/{warning_id}')
def get_risk_warning(request, warning_id: int):
    w = RiskWarning.objects.get(id=warning_id, created_by_role=ROLE)
    return serialize_detail(w)


@router.post('/risk-warnings')
def create_risk_warning(request, payload: RiskWarningCreateSchema):
    import datetime
    today = datetime.date.today()
    count = RiskWarning.objects.filter(created_at__date=today).count() + 1
    warning_no = f'RW{today.strftime("%Y%m%d")}{count:04d}'

    obj = RiskWarning.objects.create(
        warning_no=warning_no,
        batch_no=payload.batch_no or f'BATCH{today.strftime("%Y%m%d")}',
        source=payload.source or SOURCE_MANUAL,
        customer_name=payload.customer_name,
        warning_type=payload.warning_type,
        warning_level=payload.warning_level,
        status=STATUS_PENDING_DISPATCH,
        current_queue=QUEUE_CUSTOMER_OPS,
        evidence=payload.evidence,
        created_by_role=ROLE,
        created_by_name=USER_NAME,
        deadline=timezone.now() + timezone.timedelta(days=3),
    )

    add_processing_record(
        risk_warning=obj,
        action='创建预警单',
        operator_role=ROLE,
        operator_name=USER_NAME,
        comment=payload.evidence,
        to_status=STATUS_PENDING_DISPATCH,
        to_queue=QUEUE_CUSTOMER_OPS,
    )

    return serialize_detail(obj)


@router.put('/risk-warnings/{warning_id}')
def update_risk_warning(request, warning_id: int, payload: RiskWarningUpdateSchema):
    w = RiskWarning.objects.get(id=warning_id, created_by_role=ROLE)
    if w.status not in [STATUS_PENDING_DISPATCH]:
        return {'error': '当前状态不可修改'}, 400

    data = payload.dict(exclude_unset=True)
    for key, value in data.items():
        if value is not None:
            setattr(w, key, value)
    w.save()

    add_processing_record(
        risk_warning=w,
        action='补正修改',
        operator_role=ROLE,
        operator_name=USER_NAME,
        comment='补正预警单信息',
    )

    return serialize_detail(w)


@router.post('/risk-warnings/{warning_id}/resubmit')
def resubmit_risk_warning(request, warning_id: int):
    w = RiskWarning.objects.get(id=warning_id, created_by_role=ROLE)
    if not w.is_returned:
        return {'error': '该预警单未被退回，无需重新提交'}, 400

    w.is_returned = False
    w.status = STATUS_PENDING_DISPATCH
    w.current_queue = QUEUE_CUSTOMER_OPS
    w.has_material_missing = False
    w.exception_reason = ''
    w.save()

    for er in w.exception_reasons.filter(reason_type=EXCEPTION_RETURNED, resolved=False):
        er.resolved = True
        er.resolved_at = timezone.now()
        er.save()

    add_processing_record(
        risk_warning=w,
        action='重新提交',
        operator_role=ROLE,
        operator_name=USER_NAME,
        comment='补正后重新提交审核',
        from_status=STATUS_PENDING_DISPATCH,
        to_status=STATUS_PENDING_DISPATCH,
        from_queue=QUEUE_CUSTOMER_OPS,
        to_queue=QUEUE_CUSTOMER_OPS,
    )

    return serialize_detail(w)


@router.post('/risk-warnings/{warning_id}/attachments')
def add_attachment(request, warning_id: int, file_name: str, file_type: str, file_size: int = 0):
    w = RiskWarning.objects.get(id=warning_id, created_by_role=ROLE)
    att = Attachment.objects.create(
        risk_warning=w,
        file_name=file_name,
        file_type=file_type,
        file_size=file_size,
        uploaded_by_role=ROLE,
        uploaded_by_name=USER_NAME,
    )
    return {
        'id': att.id,
        'file_name': att.file_name,
        'file_type': att.file_type,
        'file_size': att.file_size,
        'uploaded_by_role': att.uploaded_by_role,
        'uploaded_by_name': att.uploaded_by_name,
        'uploaded_at': att.uploaded_at,
    }


@router.post('/risk-warnings/{warning_id}/audit-notes')
def add_audit_note(request, warning_id: int, payload: AuditNoteCreateSchema):
    w = RiskWarning.objects.get(id=warning_id, created_by_role=ROLE)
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
