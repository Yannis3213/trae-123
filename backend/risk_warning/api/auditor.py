from django.utils import timezone
from django.db.models import Q
from ninja import Router
from typing import List, Optional
from ..models import (
    RiskWarning, Attachment, ProcessingRecord, AuditNote, ExceptionReason,
    BatchImportRecord, BatchDetail, VarianceRecord, DuplicateRecord,
    STATUS_PENDING_DISPATCH, STATUS_PROCESSING, STATUS_CLOSED,
    QUEUE_CUSTOMER_OPS, QUEUE_RISK_CONTROL, QUEUE_FUNDS_MANAGER,
    ROLE_REGISTRAR, ROLE_AUDITOR, ROLE_REVIEWER,
    SOURCE_BATCH_IMPORT,
    EXCEPTION_MATERIAL_MISSING, EXCEPTION_OVERDUE, EXCEPTION_RETURNED, EXCEPTION_STATUS_CONFLICT,
    IMPORT_STATUS_SUCCESS,
    DISPOSITION_KEEP_EXISTING, DISPOSITION_OVERWRITE, DISPOSITION_CREATE_NEW, DISPOSITION_MERGE,
)
from ..schemas import (
    RiskWarningSchema, RiskWarningDetailSchema,
    DispatchSchema, ProcessSchema, ReturnSchema,
    AuditNoteCreateSchema, ExceptionReasonCreateSchema,
    RoleInfoSchema, DispositionSchema,
)
from .common import (
    serialize_risk_warning, serialize_detail,
    serialize_batch_detail, serialize_batch_detail_with_related,
    serialize_variance, serialize_variance_with_related,
    serialize_duplicate, serialize_duplicate_with_related,
    serialize_batch_import, serialize_batch_import_detail,
    add_processing_record, check_overdue,
    ROLE_NAMES, USER_NAMES,
    DISPOSITION_DISPLAY,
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


from ..models import BatchImportRecord, BatchDetail, VarianceRecord, DuplicateRecord, SOURCE_BATCH_IMPORT
from .common import (
    serialize_batch_import, serialize_batch_import_detail,
    serialize_batch_detail, serialize_batch_detail_with_related,
    serialize_variance, serialize_variance_with_related,
    serialize_duplicate, serialize_duplicate_with_related,
    IMPORT_STATUS_SUCCESS, IMPORT_STATUS_DUPLICATE,
    DISPOSITION_OVERWRITE, DISPOSITION_KEEP_EXISTING, DISPOSITION_CREATE_NEW,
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
    status: Optional[str] = None,
    risk_warning_id: Optional[int] = None,
    has_variance: Optional[bool] = None,
    has_duplicate: Optional[bool] = None,
):
    qs = BatchDetail.objects.all()
    if batch_id:
        qs = qs.filter(batch_import_id=batch_id)
    if status:
        qs = qs.filter(status=status)
    if risk_warning_id:
        qs = qs.filter(risk_warning_id=risk_warning_id)
    if has_variance:
        qs = qs.filter(variances__isnull=False).distinct()
    if has_duplicate:
        qs = qs.filter(duplicates__isnull=False).distinct()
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
    variance_type: Optional[str] = None,
):
    qs = VarianceRecord.objects.all()
    if batch_id:
        qs = qs.filter(batch_import_id=batch_id)
    if risk_warning_id:
        qs = qs.filter(risk_warning_id=risk_warning_id)
    if resolved is not None:
        qs = qs.filter(resolved=resolved)
    if variance_type:
        qs = qs.filter(variance_type=variance_type)
    return [serialize_variance(v) for v in qs]


@router.get('/batch-ledger/variances/{variance_id}')
def get_variance(request, variance_id: int):
    v = VarianceRecord.objects.get(id=variance_id)
    return serialize_variance_with_related(v)


@router.post('/batch-ledger/variances/{variance_id}/resolve')
def resolve_variance(request, variance_id: int, data: DispositionSchema):
    v = VarianceRecord.objects.get(id=variance_id)
    action = data.action or DISPOSITION_OVERWRITE
    v.resolved = True
    v.resolution = action
    v.resolved_by_role = ROLE
    v.resolved_by_name = USER_NAME
    v.resolved_at = timezone.now()
    v.save()

    rw = v.risk_warning
    original_warning_no = rw.warning_no if rw else ''
    line_no = v.batch_detail.line_no if v.batch_detail else ''
    batch_no = v.batch_import.batch_no
    comment = data.comment

    if action == DISPOSITION_OVERWRITE:
        if v.field_name == 'warning_type' and rw:
            rw.warning_type = v.new_value
        elif v.field_name == 'evidence' and rw:
            rw.evidence = v.new_value
        elif v.field_name == 'customer_name' and rw:
            rw.customer_name = v.new_value
        if rw:
            rw.save()

        after_warning_no = rw.warning_no if rw else original_warning_no
        pr = add_processing_record(
            risk_warning=rw,
            action='差异处置-覆盖现有',
            operator_role=ROLE,
            operator_name=USER_NAME,
            comment=f'【批次】{batch_no} 【行号】{line_no} 【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no} 差异字段：{v.field_name}，原值：{v.old_value}，新值：{v.new_value}，已覆盖写入预警单。{comment}',
        )
        v.processing_records.add(pr)

        if rw:
            an = AuditNote.objects.create(
                risk_warning=rw,
                note=f'【批次】{batch_no} 【行号】{line_no} 【差异处置-覆盖】字段「{v.field_name}」由「{v.old_value}」变更为「{v.new_value}」，【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no}，处置人：{USER_NAME}',
                author_role=ROLE,
                author_name=USER_NAME,
            )
            v.audit_notes.add(an)
            rw.audit_notes.add(an)

        v.batch_detail.status = IMPORT_STATUS_SUCCESS
        v.batch_detail.processed_by_role = ROLE
        v.batch_detail.processed_by_name = USER_NAME
        v.batch_detail.processed_at = timezone.now()
        v.batch_detail.save()

    elif action == DISPOSITION_KEEP_EXISTING:
        after_warning_no = original_warning_no
        pr = add_processing_record(
            risk_warning=rw,
            action='差异处置-保留现有',
            operator_role=ROLE,
            operator_name=USER_NAME,
            comment=f'【批次】{batch_no} 【行号】{line_no} 【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no} 差异字段：{v.field_name}，原值：{v.old_value}，新值：{v.new_value}，保留原值不变。{comment}',
        )
        v.processing_records.add(pr)

        if rw:
            an = AuditNote.objects.create(
                risk_warning=rw,
                note=f'【批次】{batch_no} 【行号】{line_no} 【差异处置-保留】字段「{v.field_name}」保留原值「{v.old_value}」，忽略新值「{v.new_value}」，【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no}，处置人：{USER_NAME}',
                author_role=ROLE,
                author_name=USER_NAME,
            )
            v.audit_notes.add(an)
            rw.audit_notes.add(an)

        v.batch_detail.status = IMPORT_STATUS_SUCCESS
        v.batch_detail.processed_by_role = ROLE
        v.batch_detail.processed_by_name = USER_NAME
        v.batch_detail.processed_at = timezone.now()
        v.batch_detail.save()

    elif action == DISPOSITION_MERGE:
        if v.field_name == 'evidence' and rw:
            rw.evidence = rw.evidence + '\n\n--- 合并追加 ---\n\n' + v.new_value
            rw.save()

        after_warning_no = original_warning_no
        pr = add_processing_record(
            risk_warning=rw,
            action='差异处置-合并记录',
            operator_role=ROLE,
            operator_name=USER_NAME,
            comment=f'【批次】{batch_no} 【行号】{line_no} 【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no} 差异字段：{v.field_name}，原值：{v.old_value}，新值：{v.new_value}，已合并。{comment}',
        )
        v.processing_records.add(pr)

        if rw:
            an = AuditNote.objects.create(
                risk_warning=rw,
                note=f'【批次】{batch_no} 【行号】{line_no} 【差异处置-合并】字段「{v.field_name}」将新值「{v.new_value}」合并至原记录，【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no}，处置人：{USER_NAME}',
                author_role=ROLE,
                author_name=USER_NAME,
            )
            v.audit_notes.add(an)
            rw.audit_notes.add(an)

        v.batch_detail.status = IMPORT_STATUS_SUCCESS
        v.batch_detail.processed_by_role = ROLE
        v.batch_detail.processed_by_name = USER_NAME
        v.batch_detail.processed_at = timezone.now()
        v.batch_detail.save()

    elif action == DISPOSITION_CREATE_NEW:
        import datetime
        today = datetime.date.today()
        count = RiskWarning.objects.filter(created_at__date=today).count() + 1
        warning_no = f'RW{today.strftime("%Y%m%d")}{count:04d}'
        new_w = RiskWarning.objects.create(
            warning_no=warning_no,
            batch_no=v.batch_import.batch_no,
            source=SOURCE_BATCH_IMPORT,
            customer_name=rw.customer_name if rw else '',
            warning_type=v.new_value if v.field_name == 'warning_type' else (rw.warning_type if rw else ''),
            warning_level='medium',
            status=STATUS_PENDING_DISPATCH,
            current_queue=QUEUE_RISK_CONTROL,
            evidence=v.new_value if v.field_name == 'evidence' else (rw.evidence if rw else ''),
            created_by_role=ROLE,
            created_by_name=USER_NAME,
            deadline=timezone.now() + timezone.timedelta(days=3),
        )
        after_warning_no = warning_no

        pr = add_processing_record(
            risk_warning=new_w,
            action='差异处置-新建预警单',
            operator_role=ROLE,
            operator_name=USER_NAME,
            comment=f'【批次】{batch_no} 【行号】{line_no} 【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no} 差异字段：{v.field_name}，基于新值「{v.new_value}」新建预警单。{comment}',
            to_status=STATUS_PENDING_DISPATCH,
            to_queue=QUEUE_RISK_CONTROL,
        )
        v.processing_records.add(pr)
        new_w.processing_records.add(pr)

        an = AuditNote.objects.create(
            risk_warning=new_w,
            note=f'【批次】{batch_no} 【行号】{line_no} 【差异处置-新建】基于差异字段「{v.field_name}」新值「{v.new_value}」创建，【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no}，处置人：{USER_NAME}',
            author_role=ROLE,
            author_name=USER_NAME,
        )
        v.audit_notes.add(an)
        new_w.audit_notes.add(an)

        if rw:
            an2 = AuditNote.objects.create(
                risk_warning=rw,
                note=f'【批次】{batch_no} 【行号】{line_no} 差异字段「{v.field_name}」已通过新建预警单 {after_warning_no} 处理，【处置前预警单】{original_warning_no}，处置人：{USER_NAME}',
                author_role=ROLE,
                author_name=USER_NAME,
            )
            rw.audit_notes.add(an2)

        v.batch_detail.risk_warning = new_w
        v.batch_detail.status = IMPORT_STATUS_SUCCESS
        v.batch_detail.processed_by_role = ROLE
        v.batch_detail.processed_by_name = USER_NAME
        v.batch_detail.processed_at = timezone.now()
        v.batch_detail.save()

    return serialize_variance_with_related(v)


@router.get('/batch-ledger/duplicates')
def list_duplicates(
    request,
    batch_id: Optional[int] = None,
    risk_warning_id: Optional[int] = None,
    existing_risk_warning_id: Optional[int] = None,
    pending_only: Optional[bool] = None,
    duplicate_rule: Optional[str] = None,
):
    qs = DuplicateRecord.objects.all()
    if batch_id:
        qs = qs.filter(batch_import_id=batch_id)
    if risk_warning_id:
        qs = qs.filter(
            Q(existing_risk_warning_id=risk_warning_id)
            | Q(new_risk_warning_id=risk_warning_id)
        )
    if existing_risk_warning_id:
        qs = qs.filter(existing_risk_warning_id=existing_risk_warning_id)
    if pending_only:
        qs = qs.filter(disposition='')
    if duplicate_rule:
        qs = qs.filter(duplicate_rule=duplicate_rule)
    return [serialize_duplicate(d) for d in qs]


@router.get('/batch-ledger/duplicates/{duplicate_id}')
def get_duplicate(request, duplicate_id: int):
    d = DuplicateRecord.objects.get(id=duplicate_id)
    return serialize_duplicate_with_related(d)


@router.post('/batch-ledger/duplicates/{duplicate_id}/dispose')
def dispose_duplicate(request, duplicate_id: int, data: DispositionSchema):
    d = DuplicateRecord.objects.get(id=duplicate_id)
    action = data.action or DISPOSITION_KEEP_EXISTING
    d.disposition = action
    d.disposed_by_role = ROLE
    d.disposed_by_name = USER_NAME
    d.disposed_at = timezone.now()

    existing = d.existing_risk_warning
    original_warning_no = existing.warning_no if existing else ''
    line_no = d.batch_detail.line_no if d.batch_detail else ''
    batch_no = d.batch_import.batch_no
    comment = data.comment

    if action == DISPOSITION_KEEP_EXISTING:
        d.batch_detail.risk_warning = existing
        d.batch_detail.status = IMPORT_STATUS_SUCCESS
        d.batch_detail.processed_by_role = ROLE
        d.batch_detail.processed_by_name = USER_NAME
        d.batch_detail.processed_at = timezone.now()
        d.batch_detail.save()

        after_warning_no = original_warning_no
        pr = add_processing_record(
            risk_warning=existing,
            action='重复拦截-保留现有',
            operator_role=ROLE,
            operator_name=USER_NAME,
            comment=f'【批次】{batch_no} 【行号】{line_no} 【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no} 保留现有预警单，忽略导入数据。客户：{d.incoming_customer_name}，规则：{d.get_duplicate_rule_display()}。{comment}',
        )
        d.processing_records.add(pr)

        an = AuditNote.objects.create(
            risk_warning=existing,
            note=f'【批次】{batch_no} 【行号】{line_no} 【重复拦截-保留】按{d.get_duplicate_rule_display()}规则匹配，保留现有记录，忽略导入数据「{d.incoming_customer_name}」，【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no}，处置人：{USER_NAME}',
            author_role=ROLE,
            author_name=USER_NAME,
        )
        d.audit_notes.add(an)
        existing.audit_notes.add(an)

    elif action == DISPOSITION_OVERWRITE:
        existing.customer_name = d.incoming_customer_name
        existing.warning_type = d.incoming_warning_type
        existing.evidence = d.incoming_evidence
        existing.save()

        d.batch_detail.risk_warning = existing
        d.batch_detail.status = IMPORT_STATUS_SUCCESS
        d.batch_detail.processed_by_role = ROLE
        d.batch_detail.processed_by_name = USER_NAME
        d.batch_detail.processed_at = timezone.now()
        d.batch_detail.save()

        after_warning_no = original_warning_no
        pr = add_processing_record(
            risk_warning=existing,
            action='重复拦截-覆盖现有',
            operator_role=ROLE,
            operator_name=USER_NAME,
            comment=f'【批次】{batch_no} 【行号】{line_no} 【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no} 覆盖预警单，客户名称/预警类型/证据已更新。{comment}',
        )
        d.processing_records.add(pr)

        an = AuditNote.objects.create(
            risk_warning=existing,
            note=f'【批次】{batch_no} 【行号】{line_no} 【重复拦截-覆盖】预警单 {original_warning_no} 的客户名称/预警类型/证据已按导入数据覆盖，【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no}，处置人：{USER_NAME}',
            author_role=ROLE,
            author_name=USER_NAME,
        )
        d.audit_notes.add(an)
        existing.audit_notes.add(an)

    elif action == DISPOSITION_MERGE:
        existing.evidence = existing.evidence + '\n\n--- 合并追加 ---\n\n' + d.incoming_evidence
        if d.incoming_warning_type and d.incoming_warning_type != existing.warning_type:
            existing.warning_type = existing.warning_type + '；' + d.incoming_warning_type
        existing.save()

        d.batch_detail.risk_warning = existing
        d.batch_detail.status = IMPORT_STATUS_SUCCESS
        d.batch_detail.processed_by_role = ROLE
        d.batch_detail.processed_by_name = USER_NAME
        d.batch_detail.processed_at = timezone.now()
        d.batch_detail.save()

        after_warning_no = original_warning_no
        pr = add_processing_record(
            risk_warning=existing,
            action='重复拦截-合并记录',
            operator_role=ROLE,
            operator_name=USER_NAME,
            comment=f'【批次】{batch_no} 【行号】{line_no} 【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no} 合并至预警单，证据内容已追加，预警类型已合并。{comment}',
        )
        d.processing_records.add(pr)

        an = AuditNote.objects.create(
            risk_warning=existing,
            note=f'【批次】{batch_no} 【行号】{line_no} 【重复拦截-合并】导入数据已合并至预警单 {original_warning_no}，证据追加、类型合并，【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no}，处置人：{USER_NAME}',
            author_role=ROLE,
            author_name=USER_NAME,
        )
        d.audit_notes.add(an)
        existing.audit_notes.add(an)

    elif action == DISPOSITION_CREATE_NEW:
        import datetime
        today = datetime.date.today()
        count = RiskWarning.objects.filter(created_at__date=today).count() + 1
        warning_no = f'RW{today.strftime("%Y%m%d")}{count:04d}'
        new_w = RiskWarning.objects.create(
            warning_no=warning_no,
            batch_no=d.batch_import.batch_no,
            source=SOURCE_BATCH_IMPORT,
            customer_name=d.incoming_customer_name,
            warning_type=d.incoming_warning_type,
            warning_level='medium',
            status=STATUS_PENDING_DISPATCH,
            current_queue=QUEUE_RISK_CONTROL,
            evidence=d.incoming_evidence,
            created_by_role=ROLE,
            created_by_name=USER_NAME,
            deadline=timezone.now() + timezone.timedelta(days=3),
        )
        d.new_risk_warning = new_w
        after_warning_no = warning_no

        d.batch_detail.risk_warning = new_w
        d.batch_detail.status = IMPORT_STATUS_SUCCESS
        d.batch_detail.processed_by_role = ROLE
        d.batch_detail.processed_by_name = USER_NAME
        d.batch_detail.processed_at = timezone.now()
        d.batch_detail.save()

        pr = add_processing_record(
            risk_warning=new_w,
            action='重复拦截-新建预警单',
            operator_role=ROLE,
            operator_name=USER_NAME,
            comment=f'【批次】{batch_no} 【行号】{line_no} 【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no} 基于导入数据新建预警单。{comment}',
            to_status=STATUS_PENDING_DISPATCH,
            to_queue=QUEUE_RISK_CONTROL,
        )
        d.processing_records.add(pr)
        new_w.processing_records.add(pr)

        an = AuditNote.objects.create(
            risk_warning=new_w,
            note=f'【批次】{batch_no} 【行号】{line_no} 【重复拦截-新建】基于导入数据创建预警单，【处置前预警单】{original_warning_no} 【处置后预警单】{after_warning_no}，处置人：{USER_NAME}',
            author_role=ROLE,
            author_name=USER_NAME,
        )
        d.audit_notes.add(an)
        new_w.audit_notes.add(an)

        an2 = AuditNote.objects.create(
            risk_warning=existing,
            note=f'【批次】{batch_no} 【行号】{line_no} 重复拦截：导入数据已通过新建预警单 {after_warning_no} 处置，保留本预警单 {original_warning_no} 不变，处置人：{USER_NAME}',
            author_role=ROLE,
            author_name=USER_NAME,
        )
        existing.audit_notes.add(an2)

    d.save()
    return serialize_duplicate_with_related(d)
