from django.utils import timezone
from django.db.models import Q
from ninja import Router
from typing import List, Optional
from ..models import (
    RiskWarning, Attachment, ProcessingRecord, AuditNote, ExceptionReason,
    STATUS_PENDING_DISPATCH, STATUS_PROCESSING, STATUS_CLOSED,
    QUEUE_CUSTOMER_OPS, QUEUE_RISK_CONTROL, QUEUE_FUNDS_MANAGER,
    ROLE_REGISTRAR, ROLE_AUDITOR, ROLE_REVIEWER,
    EXCEPTION_RETURNED,
)
from ..schemas import (
    RiskWarningSchema, RiskWarningDetailSchema,
    ProcessSchema, ReturnSchema,
    AuditNoteCreateSchema,
    RoleInfoSchema,
)
from .common import (
    serialize_risk_warning, serialize_detail,
    add_processing_record, check_overdue,
    ROLE_NAMES, USER_NAMES,
)

router = Router(tags=['复核负责人接口'])

ROLE = ROLE_REVIEWER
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
    pending_review = RiskWarning.objects.filter(
        status=STATUS_PROCESSING,
        current_queue=QUEUE_FUNDS_MANAGER,
    )
    return {
        'pending_review': pending_review.count(),
        'today_closed': RiskWarning.objects.filter(
            status=STATUS_CLOSED,
            closed_at__date=timezone.now().date(),
        ).count(),
        'total_closed': RiskWarning.objects.filter(status=STATUS_CLOSED).count(),
        'returned_total': RiskWarning.objects.filter(is_returned=True).count(),
        'overdue': pending_review.filter(is_overdue=True).count(),
    }


@router.get('/risk-warnings')
def list_risk_warnings(
    request,
    status: Optional[str] = None,
    queue: Optional[str] = None,
    keyword: Optional[str] = None,
    view: Optional[str] = None,
):
    check_overdue()
    qs = RiskWarning.objects.all()
    if view == 'pending_review':
        qs = qs.filter(status=STATUS_PROCESSING, current_queue=QUEUE_FUNDS_MANAGER)
    elif view == 'archived':
        qs = qs.filter(status=STATUS_CLOSED)
    if status:
        qs = qs.filter(status=status)
    if queue:
        qs = qs.filter(current_queue=queue)
    if keyword:
        qs = qs.filter(warning_no__icontains=keyword) | qs.filter(customer_name__icontains=keyword)
    return [serialize_risk_warning(w) for w in qs]


@router.get('/risk-warnings/{warning_id}')
def get_risk_warning(request, warning_id: int):
    w = RiskWarning.objects.get(id=warning_id)
    return serialize_detail(w)


@router.post('/risk-warnings/{warning_id}/review')
def review_risk_warning(request, warning_id: int, payload: ProcessSchema):
    w = RiskWarning.objects.get(id=warning_id)
    if w.status == STATUS_CLOSED:
        return {'error': '已关闭的预警单不可复核'}, 400

    old_status = w.status
    old_queue = w.current_queue

    if payload.action == 'approve':
        w.status = STATUS_CLOSED
        w.closed_by = USER_NAME
        w.closed_at = timezone.now()
    elif payload.action == 'return':
        w.status = STATUS_PROCESSING
        w.current_queue = QUEUE_RISK_CONTROL

    w.save()

    action_map = {
        'approve': '复核归档',
        'return': '复核退回',
        'reject': '复核驳回',
    }

    add_processing_record(
        risk_warning=w,
        action=action_map.get(payload.action, '复核'),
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

    w.status = STATUS_PROCESSING
    w.current_queue = QUEUE_RISK_CONTROL
    w.is_returned = True
    if not w.exception_reason:
        w.exception_reason = payload.reason
    w.save()

    ExceptionReason.objects.create(
        risk_warning=w,
        reason_type=EXCEPTION_RETURNED,
        description=f'复核退回：{payload.reason}',
        created_by_role=ROLE,
        created_by_name=USER_NAME,
    )

    add_processing_record(
        risk_warning=w,
        action='复核退回',
        operator_role=ROLE,
        operator_name=USER_NAME,
        comment=f'退回原因：{payload.reason}；{payload.comment}',
        from_status=old_status,
        to_status=STATUS_PROCESSING,
        from_queue=old_queue,
        to_queue=QUEUE_RISK_CONTROL,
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


from ..models import BatchImportRecord, BatchDetail, VarianceRecord, DuplicateRecord
from .common import (
    serialize_batch_import, serialize_batch_import_detail,
    serialize_batch_detail, serialize_batch_detail_with_related,
    serialize_variance, serialize_variance_with_related,
    serialize_duplicate, serialize_duplicate_with_related,
)


@router.get('/batch-ledger/statistics')
def get_batch_ledger_stats(request):
    batches = BatchImportRecord.objects.all()
    details = BatchDetail.objects.all()
    variances = VarianceRecord.objects.all()
    duplicates = DuplicateRecord.objects.all()
    return {
        'total_batches': batches.count(),
        'total_records': details.count(),
        'success_count': details.filter(status='success').count(),
        'failed_count': details.filter(status='failed').count(),
        'duplicate_count': duplicates.count(),
        'variance_count': variances.count(),
        'pending_disposition_count': (
            duplicates.filter(disposition='').count()
            + variances.filter(resolved=False).count()
        ),
    }


@router.get('/batch-ledger/batches')
def list_batches(request, keyword: Optional[str] = None):
    qs = BatchImportRecord.objects.all()
    if keyword:
        qs = qs.filter(batch_no__icontains=keyword) | qs.filter(original_file_name__icontains=keyword)
    return [serialize_batch_import(b) for b in qs]


@router.get('/batch-ledger/batches/{batch_id}')
def get_batch_detail(request, batch_id: int):
    batch = BatchImportRecord.objects.get(id=batch_id)
    return serialize_batch_import_detail(batch)


@router.get('/batch-ledger/details')
def list_batch_details(
    request,
    batch_id: Optional[int] = None,
    risk_warning_id: Optional[int] = None,
    status: Optional[str] = None,
):
    qs = BatchDetail.objects.all()
    if batch_id:
        qs = qs.filter(batch_import_id=batch_id)
    if risk_warning_id:
        qs = qs.filter(risk_warning_id=risk_warning_id)
    if status:
        qs = qs.filter(status=status)
    return [serialize_batch_detail(d) for d in qs]


@router.get('/batch-ledger/details/{detail_id}')
def get_batch_detail_item(request, detail_id: int):
    d = BatchDetail.objects.get(id=detail_id)
    return serialize_batch_detail_with_related(d)


@router.get('/batch-ledger/variances')
def list_variances(
    request,
    batch_id: Optional[int] = None,
    risk_warning_id: Optional[int] = None,
    resolved: Optional[bool] = None,
):
    qs = VarianceRecord.objects.all()
    if batch_id:
        qs = qs.filter(batch_import_id=batch_id)
    if risk_warning_id:
        qs = qs.filter(risk_warning_id=risk_warning_id)
    if resolved is not None:
        qs = qs.filter(resolved=resolved)
    return [serialize_variance(v) for v in qs]


@router.get('/batch-ledger/variances/{variance_id}')
def get_variance(request, variance_id: int):
    v = VarianceRecord.objects.get(id=variance_id)
    return serialize_variance_with_related(v)


@router.get('/batch-ledger/duplicates')
def list_duplicates(
    request,
    batch_id: Optional[int] = None,
    existing_risk_warning_id: Optional[int] = None,
    risk_warning_id: Optional[int] = None,
):
    qs = DuplicateRecord.objects.all()
    if batch_id:
        qs = qs.filter(batch_import_id=batch_id)
    if existing_risk_warning_id:
        qs = qs.filter(existing_risk_warning_id=existing_risk_warning_id)
    if risk_warning_id:
        qs = qs.filter(
            Q(existing_risk_warning_id=risk_warning_id)
            | Q(new_risk_warning_id=risk_warning_id)
        )
    return [serialize_duplicate(d) for d in qs]


@router.get('/batch-ledger/duplicates/{duplicate_id}')
def get_duplicate(request, duplicate_id: int):
    d = DuplicateRecord.objects.get(id=duplicate_id)
    return serialize_duplicate_with_related(d)
