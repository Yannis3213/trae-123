from django.utils import timezone
from ..models import (
    RiskWarning, ProcessingRecord, ExceptionReason,
    BatchImportRecord, BatchDetail, VarianceRecord, DuplicateRecord,
    STATUS_PENDING_DISPATCH, STATUS_PROCESSING, STATUS_CLOSED,
    QUEUE_CUSTOMER_OPS, QUEUE_RISK_CONTROL, QUEUE_FUNDS_MANAGER,
    ROLE_REGISTRAR, ROLE_AUDITOR, ROLE_REVIEWER,
    EXCEPTION_MATERIAL_MISSING, EXCEPTION_OVERDUE, EXCEPTION_RETURNED, EXCEPTION_STATUS_CONFLICT,
    IMPORT_STATUS_PENDING, IMPORT_STATUS_SUCCESS, IMPORT_STATUS_FAILED,
    IMPORT_STATUS_DUPLICATE, IMPORT_STATUS_VARIANCE,
    VARIANCE_TYPE_FIELD_VALUE, VARIANCE_TYPE_EVIDENCE, VARIANCE_TYPE_MISSING_FIELD, VARIANCE_TYPE_STRUCTURE,
    DUPLICATE_RULE_CUSTOMER_NAME, DUPLICATE_RULE_CUSTOMER_NAME_AND_TYPE, DUPLICATE_RULE_CUSTOMER_CREDIT_CODE,
    DISPOSITION_KEEP_EXISTING, DISPOSITION_OVERWRITE, DISPOSITION_CREATE_NEW, DISPOSITION_MERGE,
)

IMPORT_STATUS_DISPLAY = {
    IMPORT_STATUS_PENDING: '待处理',
    IMPORT_STATUS_SUCCESS: '导入成功',
    IMPORT_STATUS_FAILED: '导入失败',
    IMPORT_STATUS_DUPLICATE: '重复拦截',
    IMPORT_STATUS_VARIANCE: '存在差异',
}

VARIANCE_TYPE_DISPLAY = {
    VARIANCE_TYPE_FIELD_VALUE: '字段值差异',
    VARIANCE_TYPE_EVIDENCE: '证据内容差异',
    VARIANCE_TYPE_MISSING_FIELD: '缺失字段差异',
    VARIANCE_TYPE_STRUCTURE: '数据结构差异',
}

DUPLICATE_RULE_DISPLAY = {
    DUPLICATE_RULE_CUSTOMER_NAME: '按客户名称',
    DUPLICATE_RULE_CUSTOMER_NAME_AND_TYPE: '按客户+预警类型',
    DUPLICATE_RULE_CUSTOMER_CREDIT_CODE: '按统一社会信用代码',
}

DISPOSITION_DISPLAY = {
    DISPOSITION_KEEP_EXISTING: '保留现有',
    DISPOSITION_OVERWRITE: '覆盖现有',
    DISPOSITION_CREATE_NEW: '新建预警单',
    DISPOSITION_MERGE: '合并记录',
    '': '待处置',
}

ROLE_NAMES = {
    ROLE_REGISTRAR: '风险预警登记员',
    ROLE_AUDITOR: '风险预警审核主管',
    ROLE_REVIEWER: '供应链金融平台复核负责人',
}

USER_NAMES = {
    ROLE_REGISTRAR: '张明',
    ROLE_AUDITOR: '李华',
    ROLE_REVIEWER: '王芳',
}

STATUS_DISPLAY = {
    STATUS_PENDING_DISPATCH: '待派发',
    STATUS_PROCESSING: '处理中',
    STATUS_CLOSED: '已关闭',
}

QUEUE_DISPLAY = {
    QUEUE_CUSTOMER_OPS: '客户运营补齐材料',
    QUEUE_RISK_CONTROL: '风控审核办理',
    QUEUE_FUNDS_MANAGER: '资金经理收口',
}

SOURCE_DISPLAY = {
    'batch_import': '批量导入',
    'manual': '手工补录',
    'customer_ops': '客户运营补录',
}


def serialize_batch_import(obj: BatchImportRecord) -> dict:
    return {
        'id': obj.id,
        'batch_no': obj.batch_no,
        'source': obj.source,
        'source_display': SOURCE_DISPLAY.get(obj.source, obj.source),
        'total_count': obj.total_count,
        'success_count': obj.success_count,
        'failed_count': obj.failed_count,
        'duplicate_count': obj.duplicate_count,
        'variance_count': obj.variance_count,
        'imported_by_role': obj.imported_by_role,
        'imported_by_name': obj.imported_by_name,
        'imported_at': obj.imported_at,
        'original_file_name': obj.original_file_name,
        'status': obj.status,
    }


def serialize_batch_detail(obj: BatchDetail) -> dict:
    has_variance = obj.variances.exists()
    has_duplicate = obj.duplicates.exists()
    risk_warning_obj = obj.risk_warning
    return {
        'id': obj.id,
        'record_type': 'batch_detail',
        'batch_import_id': obj.batch_import_id,
        'batch_import': {
            'id': obj.batch_import_id,
            'batch_no': obj.batch_import.batch_no,
            'source': obj.batch_import.source,
            'source_display': SOURCE_DISPLAY.get(obj.batch_import.source, obj.batch_import.source),
        },
        'line_no': obj.line_no,
        'row_data': obj.row_data,
        'status': obj.status,
        'status_display': IMPORT_STATUS_DISPLAY.get(obj.status, obj.status),
        'risk_warning_id': obj.risk_warning_id,
        'risk_warning_no': risk_warning_obj.warning_no if risk_warning_obj else None,
        'risk_warning': serialize_risk_warning(risk_warning_obj) if risk_warning_obj else None,
        'related_warnings_summary': {
            'original_warning_no': risk_warning_obj.warning_no if risk_warning_obj else None,
            'new_warning_no': None,
        },
        'error_message': obj.error_message,
        'processed_by_role': obj.processed_by_role,
        'processed_by_name': obj.processed_by_name,
        'processed_at': obj.processed_at,
        'has_variance': has_variance,
        'has_duplicate': has_duplicate,
        'created_at': obj.created_at,
    }


def serialize_batch_detail_with_related(obj: BatchDetail) -> dict:
    data = serialize_batch_detail(obj)
    data['attachments'] = [
        {
            'id': a.id,
            'file_name': a.file_name,
            'file_type': a.file_type,
            'file_size': a.file_size,
            'uploaded_by_role': a.uploaded_by_role,
            'uploaded_by_name': a.uploaded_by_name,
            'uploaded_at': a.uploaded_at,
        }
        for a in obj.attachments.all()
    ]
    data['processing_records'] = [
        {
            'id': r.id,
            'action': r.action,
            'operator_role': r.operator_role,
            'operator_name': r.operator_name,
            'comment': r.comment,
            'from_status': r.from_status,
            'to_status': r.to_status,
            'from_queue': r.from_queue,
            'to_queue': r.to_queue,
            'created_at': r.created_at,
        }
        for r in obj.processing_records.all()
    ]
    data['audit_notes'] = [
        {
            'id': n.id,
            'note': n.note,
            'author_role': n.author_role,
            'author_name': n.author_name,
            'created_at': n.created_at,
        }
        for n in obj.audit_notes.all()
    ]
    return data


def serialize_variance(obj: VarianceRecord) -> dict:
    risk_warning_obj = obj.risk_warning
    batch_detail_obj = obj.batch_detail
    return {
        'id': obj.id,
        'record_type': 'variance',
        'batch_import_id': obj.batch_import_id,
        'batch_import': {
            'id': obj.batch_import_id,
            'batch_no': obj.batch_import.batch_no,
            'source': obj.batch_import.source,
            'source_display': SOURCE_DISPLAY.get(obj.batch_import.source, obj.batch_import.source),
        },
        'batch_detail_id': obj.batch_detail_id,
        'batch_detail_summary': {
            'id': obj.batch_detail_id,
            'line_no': batch_detail_obj.line_no if batch_detail_obj else None,
            'status': batch_detail_obj.status if batch_detail_obj else None,
            'status_display': IMPORT_STATUS_DISPLAY.get(batch_detail_obj.status, batch_detail_obj.status) if batch_detail_obj else None,
            'risk_warning_id': batch_detail_obj.risk_warning_id if batch_detail_obj else None,
        } if batch_detail_obj else None,
        'variance_type': obj.variance_type,
        'variance_type_display': VARIANCE_TYPE_DISPLAY.get(obj.variance_type, obj.variance_type),
        'field_name': obj.field_name,
        'old_value': obj.old_value,
        'new_value': obj.new_value,
        'description': obj.description,
        'risk_warning_id': obj.risk_warning_id,
        'risk_warning_no': risk_warning_obj.warning_no if risk_warning_obj else None,
        'risk_warning': serialize_risk_warning(risk_warning_obj) if risk_warning_obj else None,
        'related_warnings_summary': {
            'original_warning_no': risk_warning_obj.warning_no if risk_warning_obj else None,
            'new_warning_no': None,
        },
        'resolved': obj.resolved,
        'resolution': obj.resolution,
        'resolution_display': DISPOSITION_DISPLAY.get(obj.resolution, obj.resolution),
        'resolved_by_role': obj.resolved_by_role,
        'resolved_by_name': obj.resolved_by_name,
        'resolved_at': obj.resolved_at,
        'disposed_by_role': obj.resolved_by_role,
        'disposed_by_name': obj.resolved_by_name,
        'disposed_at': obj.resolved_at,
        'created_at': obj.created_at,
    }


def serialize_variance_with_related(obj: VarianceRecord) -> dict:
    data = serialize_variance(obj)
    data['attachments'] = [
        {
            'id': a.id,
            'file_name': a.file_name,
            'file_type': a.file_type,
            'file_size': a.file_size,
            'uploaded_by_role': a.uploaded_by_role,
            'uploaded_by_name': a.uploaded_by_name,
            'uploaded_at': a.uploaded_at,
        }
        for a in obj.attachments.all()
    ]
    data['processing_records'] = [
        {
            'id': r.id,
            'action': r.action,
            'operator_role': r.operator_role,
            'operator_name': r.operator_name,
            'comment': r.comment,
            'from_status': r.from_status,
            'to_status': r.to_status,
            'from_queue': r.from_queue,
            'to_queue': r.to_queue,
            'created_at': r.created_at,
        }
        for r in obj.processing_records.all()
    ]
    data['audit_notes'] = [
        {
            'id': n.id,
            'note': n.note,
            'author_role': n.author_role,
            'author_name': n.author_name,
            'created_at': n.created_at,
        }
        for n in obj.audit_notes.all()
    ]
    return data


def serialize_duplicate(obj: DuplicateRecord) -> dict:
    existing_obj = obj.existing_risk_warning
    new_obj = obj.new_risk_warning
    batch_detail_obj = obj.batch_detail
    return {
        'id': obj.id,
        'record_type': 'duplicate',
        'batch_import_id': obj.batch_import_id,
        'batch_import': {
            'id': obj.batch_import_id,
            'batch_no': obj.batch_import.batch_no,
            'source': obj.batch_import.source,
            'source_display': SOURCE_DISPLAY.get(obj.batch_import.source, obj.batch_import.source),
        },
        'batch_detail_id': obj.batch_detail_id,
        'batch_detail_summary': {
            'id': obj.batch_detail_id,
            'line_no': batch_detail_obj.line_no if batch_detail_obj else None,
            'status': batch_detail_obj.status if batch_detail_obj else None,
            'status_display': IMPORT_STATUS_DISPLAY.get(batch_detail_obj.status, batch_detail_obj.status) if batch_detail_obj else None,
            'risk_warning_id': batch_detail_obj.risk_warning_id if batch_detail_obj else None,
        } if batch_detail_obj else None,
        'duplicate_rule': obj.duplicate_rule,
        'duplicate_rule_display': DUPLICATE_RULE_DISPLAY.get(obj.duplicate_rule, obj.duplicate_rule),
        'duplicate_field': obj.duplicate_field,
        'existing_risk_warning_id': obj.existing_risk_warning_id,
        'existing_risk_warning_no': existing_obj.warning_no if existing_obj else None,
        'existing_customer_name': existing_obj.customer_name if existing_obj else None,
        'existing_risk_warning': serialize_risk_warning(existing_obj) if existing_obj else None,
        'incoming_customer_name': obj.incoming_customer_name,
        'incoming_warning_type': obj.incoming_warning_type,
        'incoming_evidence': obj.incoming_evidence,
        'related_warnings_summary': {
            'original_warning_no': existing_obj.warning_no if existing_obj else None,
            'new_warning_no': new_obj.warning_no if new_obj else None,
        },
        'disposition': obj.disposition,
        'disposition_display': DISPOSITION_DISPLAY.get(obj.disposition, ''),
        'disposed_by_role': obj.disposed_by_role,
        'disposed_by_name': obj.disposed_by_name,
        'disposed_at': obj.disposed_at,
        'new_risk_warning_id': obj.new_risk_warning_id,
        'new_risk_warning_no': new_obj.warning_no if new_obj else None,
        'new_risk_warning': serialize_risk_warning(new_obj) if new_obj else None,
        'created_at': obj.created_at,
    }


def serialize_duplicate_with_related(obj: DuplicateRecord) -> dict:
    data = serialize_duplicate(obj)
    data['attachments'] = [
        {
            'id': a.id,
            'file_name': a.file_name,
            'file_type': a.file_type,
            'file_size': a.file_size,
            'uploaded_by_role': a.uploaded_by_role,
            'uploaded_by_name': a.uploaded_by_name,
            'uploaded_at': a.uploaded_at,
        }
        for a in obj.attachments.all()
    ]
    data['processing_records'] = [
        {
            'id': r.id,
            'action': r.action,
            'operator_role': r.operator_role,
            'operator_name': r.operator_name,
            'comment': r.comment,
            'from_status': r.from_status,
            'to_status': r.to_status,
            'from_queue': r.from_queue,
            'to_queue': r.to_queue,
            'created_at': r.created_at,
        }
        for r in obj.processing_records.all()
    ]
    data['audit_notes'] = [
        {
            'id': n.id,
            'note': n.note,
            'author_role': n.author_role,
            'author_name': n.author_name,
            'created_at': n.created_at,
        }
        for n in obj.audit_notes.all()
    ]
    return data


def serialize_batch_import_detail(obj: BatchImportRecord) -> dict:
    data = serialize_batch_import(obj)
    data['details'] = [serialize_batch_detail(d) for d in obj.details.all()]
    data['variances'] = [serialize_variance(v) for v in obj.variances.all()]
    data['duplicates'] = [serialize_duplicate(d) for d in obj.duplicates.all()]
    return data


def serialize_risk_warning(obj: RiskWarning) -> dict:
    data = {
        'id': obj.id,
        'warning_no': obj.warning_no,
        'batch_no': obj.batch_no,
        'source': obj.source,
        'source_display': SOURCE_DISPLAY.get(obj.source, obj.source),
        'customer_name': obj.customer_name,
        'warning_type': obj.warning_type,
        'warning_level': obj.warning_level,
        'status': obj.status,
        'status_display': STATUS_DISPLAY.get(obj.status, obj.status),
        'current_queue': obj.current_queue,
        'current_queue_display': QUEUE_DISPLAY.get(obj.current_queue, obj.current_queue),
        'evidence': obj.evidence,
        'exception_reason': obj.exception_reason,
        'is_overdue': obj.is_overdue,
        'has_material_missing': obj.has_material_missing,
        'has_status_conflict': obj.has_status_conflict,
        'is_returned': obj.is_returned,
        'deadline': obj.deadline,
        'created_by_role': obj.created_by_role,
        'created_by_name': obj.created_by_name,
        'created_at': obj.created_at,
        'updated_at': obj.updated_at,
        'closed_at': obj.closed_at,
        'closed_by': obj.closed_by,
    }
    return data


def serialize_detail(obj: RiskWarning) -> dict:
    data = serialize_risk_warning(obj)
    data['attachments'] = [
        {
            'id': a.id,
            'file_name': a.file_name,
            'file_type': a.file_type,
            'file_size': a.file_size,
            'uploaded_by_role': a.uploaded_by_role,
            'uploaded_by_name': a.uploaded_by_name,
            'uploaded_at': a.uploaded_at,
        }
        for a in obj.attachments.all()
    ]
    data['processing_records'] = [
        {
            'id': r.id,
            'action': r.action,
            'operator_role': r.operator_role,
            'operator_name': r.operator_name,
            'comment': r.comment,
            'from_status': r.from_status,
            'to_status': r.to_status,
            'from_queue': r.from_queue,
            'to_queue': r.to_queue,
            'created_at': r.created_at,
        }
        for r in obj.processing_records.all()
    ]
    data['audit_notes'] = [
        {
            'id': n.id,
            'note': n.note,
            'author_role': n.author_role,
            'author_name': n.author_name,
            'created_at': n.created_at,
        }
        for n in obj.audit_notes.all()
    ]
    data['exception_reasons'] = [
        {
            'id': e.id,
            'reason_type': e.reason_type,
            'description': e.description,
            'resolved': e.resolved,
            'resolved_at': e.resolved_at,
            'created_by_role': e.created_by_role,
            'created_by_name': e.created_by_name,
            'created_at': e.created_at,
        }
        for e in obj.exception_reasons.all()
    ]
    return data


def add_processing_record(
    risk_warning: RiskWarning,
    action: str,
    operator_role: str,
    operator_name: str,
    comment: str = '',
    from_status: str = '',
    to_status: str = '',
    from_queue: str = '',
    to_queue: str = '',
) -> ProcessingRecord:
    return ProcessingRecord.objects.create(
        risk_warning=risk_warning,
        action=action,
        operator_role=operator_role,
        operator_name=operator_name,
        comment=comment,
        from_status=from_status,
        to_status=to_status,
        from_queue=from_queue,
        to_queue=to_queue,
    )


def check_overdue():
    now = timezone.now()
    overdue_qs = RiskWarning.objects.filter(
        status__in=[STATUS_PENDING_DISPATCH, STATUS_PROCESSING],
        deadline__lt=now,
        is_overdue=False,
    )
    for w in overdue_qs:
        w.is_overdue = True
        w.exception_reason = '处理超时，已逾期'
        w.save()
        ExceptionReason.objects.create(
            risk_warning=w,
            reason_type=EXCEPTION_OVERDUE,
            description=f'预警单超过截止时间 {w.deadline}',
            created_by_role=ROLE_AUDITOR,
            created_by_name='系统',
        )
