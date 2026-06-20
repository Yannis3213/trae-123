from django.utils import timezone
from ..models import (
    RiskWarning, ProcessingRecord, ExceptionReason,
    STATUS_PENDING_DISPATCH, STATUS_PROCESSING, STATUS_CLOSED,
    QUEUE_CUSTOMER_OPS, QUEUE_RISK_CONTROL, QUEUE_FUNDS_MANAGER,
    ROLE_REGISTRAR, ROLE_AUDITOR, ROLE_REVIEWER,
    EXCEPTION_MATERIAL_MISSING, EXCEPTION_OVERDUE, EXCEPTION_RETURNED, EXCEPTION_STATUS_CONFLICT,
)
from ..schemas import (
    RiskWarningSchema, RiskWarningDetailSchema,
    AttachmentSchema, ProcessingRecordSchema,
    AuditNoteSchema, ExceptionReasonSchema,
)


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
