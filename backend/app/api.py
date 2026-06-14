import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from datetime import timedelta
from typing import List, Optional

from django.conf import settings
from django.utils import timezone
from django.db.models import Q
from ninja import NinjaAPI, Query, Header
from ninja.errors import HttpError

from app.models import (
    User, Role, RecordStatus, ScheduleRecord, Attachment,
    ProcessingRecord, AuditNote, ExceptionReason
)
from app.schemas import (
    UserSchema, ScheduleRecordListItem, ScheduleRecordDetail,
    ScheduleRecordCreate, ScheduleRecordUpdate,
    ActionSubmit, ActionReturn, ActionRecheck, ActionArchive,
    BatchResultItem, BatchActionRequest,
    RecordListQuery, PaginatedResponse, StatisticsData, ModuleStatistics,
    AttachmentSchema, ProcessingRecordSchema, AuditNoteSchema, ExceptionReasonSchema,
    RecordActionsResponse, ActionOption,
)


api = NinjaAPI(title='便利店连锁-月底集中处理排班记录系统', version='1.0.0')


STATUS_NAMES = {s.value: s.label for s in RecordStatus}
ROLE_NAMES = {r.value: r.label for r in Role}


def serialize_attachment(a):
    return {
        'id': a.id,
        'file_name': a.file_name,
        'file_type': a.file_type,
        'file_url': a.file_url,
        'uploaded_by': a.uploaded_by,
        'uploaded_by_name': a.uploaded_by_name,
        'uploaded_at': a.uploaded_at,
        'category': a.category,
    }


def serialize_processing_record(p):
    return {
        'id': p.id,
        'action': p.action,
        'action_name': p.action_name,
        'operator': p.operator,
        'operator_name': p.operator_name,
        'operator_role': p.operator_role,
        'operator_role_name': p.operator_role_name,
        'from_status': p.from_status,
        'to_status': p.to_status,
        'opinion': p.opinion,
        'remark': p.remark,
        'created_at': p.created_at,
    }


def serialize_audit_note(n):
    return {
        'id': n.id,
        'note_type': n.note_type,
        'content': n.content,
        'operator': n.operator,
        'operator_name': n.operator_name,
        'created_at': n.created_at,
    }


def serialize_exception_reason(e):
    return {
        'id': e.id,
        'reason_type': e.reason_type,
        'reason': e.reason,
        'reported_by': e.reported_by,
        'reported_by_name': e.reported_by_name,
        'is_resolved': e.is_resolved,
        'resolved_at': e.resolved_at,
        'created_at': e.created_at,
    }


def compute_record_group(r):
    if r.status == RecordStatus.ARCHIVED:
        return 'completed'
    if r.status == RecordStatus.RECHECKED:
        return 'completed'
    has_missing = (not r.shift_count or not r.shift_evidence
                   or not r.attendance_count or not r.attendance_evidence)
    if has_missing and r.status in [RecordStatus.DRAFT, RecordStatus.EXCEPTION, RecordStatus.PENDING_CONFIRM]:
        return 'missing'
    return 'pending'


def serialize_record_list_item(r):
    now = timezone.now()
    warning_days = getattr(settings, 'WARNING_DAYS', 1)
    warning_threshold = now + timedelta(days=warning_days)
    urgency = 'normal'
    if r.deadline:
        if r.deadline < now:
            urgency = 'overdue'
        elif r.deadline <= warning_threshold:
            urgency = 'warning'
    return {
        'id': r.id,
        'record_no': r.record_no,
        'store_name': r.store_name,
        'schedule_month': r.schedule_month,
        'shift_count': r.shift_count,
        'attendance_count': r.attendance_count,
        'status': r.status,
        'status_name': STATUS_NAMES.get(r.status, r.status),
        'version': r.version,
        'created_by': r.created_by,
        'created_by_name': r.created_by_name,
        'created_at': r.created_at,
        'current_handler': r.current_handler,
        'current_handler_name': r.current_handler_name,
        'deadline': r.deadline,
        'urgency_level': urgency,
        'updated_at': r.updated_at,
        'group_name': compute_record_group(r),
    }


def serialize_record_detail(r):
    data = serialize_record_list_item(r)
    data.update({
        'shift_evidence': r.shift_evidence,
        'attendance_evidence': r.attendance_evidence,
        'last_opinion': r.last_opinion,
        'last_operator': r.last_operator,
        'last_operator_name': r.last_operator_name,
        'attachments': [serialize_attachment(a) for a in r.attachments.all()],
        'processing_records': [serialize_processing_record(p) for p in r.processing_records.all()],
        'audit_notes': [serialize_audit_note(n) for n in r.audit_notes.all()],
        'exception_reasons': [serialize_exception_reason(e) for e in r.exception_reasons.all()],
    })
    return data


def get_current_user(x_user_username: str = Header(None)) -> User:
    if not x_user_username:
        raise HttpError(401, '未提供用户信息')
    try:
        user = User.objects.get(username=x_user_username)
        return user
    except User.DoesNotExist:
        raise HttpError(401, '用户不存在')


def add_processing_record(record, action, action_name, user, from_status, to_status, opinion='', remark=''):
    ProcessingRecord.objects.create(
        record=record,
        action=action,
        action_name=action_name,
        operator=user.username,
        operator_name=user.real_name,
        operator_role=user.role,
        operator_role_name=ROLE_NAMES.get(user.role, user.role),
        from_status=from_status,
        to_status=to_status,
        opinion=opinion,
        remark=remark,
    )


def add_audit_note(record, note_type, content, user):
    AuditNote.objects.create(
        record=record,
        note_type=note_type,
        content=content,
        operator=user.username,
        operator_name=user.real_name,
    )


def add_exception_reason(record, reason_type, reason, user):
    ExceptionReason.objects.create(
        record=record,
        reason_type=reason_type,
        reason=reason,
        reported_by=user.username,
        reported_by_name=user.real_name,
    )


def check_evidence_required(record, action: str) -> List[str]:
    missing = []
    if action in ['submit', 'recheck']:
        if record.shift_count <= 0:
            missing.append('班次排班数量')
        if not record.shift_evidence:
            missing.append('班次排班证据')
        if record.attendance_count <= 0:
            missing.append('考勤确认数量')
        if not record.attendance_evidence:
            missing.append('考勤确认证据')
    return missing


def check_version(record: ScheduleRecord, version: int):
    if record.version != version:
        raise HttpError(409, f'版本冲突，当前版本为{record.version}，请刷新后重试')


def check_status(record: ScheduleRecord, allowed_statuses: List[str], action_name: str):
    if record.status not in allowed_statuses:
        status_label = STATUS_NAMES.get(record.status, record.status)
        raise HttpError(400, f'状态不允许{action_name}，当前状态：{status_label}')


def check_role(user: User, allowed_roles: List[str], action_name: str):
    if user.role not in allowed_roles:
        role_label = ROLE_NAMES.get(user.role, user.role)
        raise HttpError(403, f'无权限{action_name}，当前角色：{role_label}')


def check_handler(record: ScheduleRecord, user: User, action_name: str):
    if record.current_handler and record.current_handler != user.username:
        raise HttpError(403, f'该记录当前处理人为{record.current_handler_name}，您无权{action_name}')


def check_overdue(record: ScheduleRecord, action_name: str):
    if record.is_overdue:
        raise HttpError(400, f'该记录已超期，不能{action_name}，请先处理超期问题')


def generate_record_no() -> str:
    prefix = 'PB' + timezone.now().strftime('%Y%m')
    count = ScheduleRecord.objects.filter(record_no__startswith=prefix).count()
    return f'{prefix}{count + 1:04d}'


def set_deadline(record):
    deadline_days = getattr(settings, 'DEADLINE_DAYS', 3)
    record.deadline = timezone.now() + timedelta(days=deadline_days)


def enrich_record_list_item(item):
    item.status_name = STATUS_NAMES.get(item.status, item.status)
    return item


@api.get('/users/current', response=UserSchema, tags=['用户'])
def get_current_user_info(request, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    return {
        'id': user.id,
        'username': user.username,
        'real_name': user.real_name,
        'role': user.role,
        'role_name': ROLE_NAMES.get(user.role, user.role),
    }


@api.get('/users', response=List[UserSchema], tags=['用户'])
def list_users(request):
    users = User.objects.all()
    return [
        {
            'id': u.id,
            'username': u.username,
            'real_name': u.real_name,
            'role': u.role,
            'role_name': ROLE_NAMES.get(u.role, u.role),
        }
        for u in users
    ]


@api.get('/records/statistics', response=StatisticsData, tags=['排班记录'])
def get_statistics(request, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    qs = ScheduleRecord.objects.all()

    stats = {
        'total': qs.count(),
        'pending_confirm': qs.filter(status=RecordStatus.PENDING_CONFIRM).count(),
        'pending_review': qs.filter(status=RecordStatus.PENDING_REVIEW).count(),
        'exception': qs.filter(status=RecordStatus.EXCEPTION).count(),
        'rechecked': qs.filter(status=RecordStatus.RECHECKED).count(),
        'archived': qs.filter(status=RecordStatus.ARCHIVED).count(),
        'overdue': 0,
        'warning': 0,
        'normal': 0,
    }

    now = timezone.now()
    warning_days = getattr(settings, 'WARNING_DAYS', 1)
    warning_threshold = now + timedelta(days=warning_days)

    for r in qs.exclude(deadline__isnull=True):
        if r.deadline < now:
            stats['overdue'] += 1
        elif r.deadline <= warning_threshold:
            stats['warning'] += 1
        else:
            stats['normal'] += 1

    return stats


@api.get('/records/module-statistics', response=List[ModuleStatistics], tags=['排班记录'])
def get_module_statistics(request, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    qs = ScheduleRecord.objects.all()

    active_statuses = [
        RecordStatus.DRAFT, RecordStatus.PENDING_CONFIRM,
        RecordStatus.PENDING_REVIEW, RecordStatus.EXCEPTION,
    ]
    completed_statuses = [RecordStatus.RECHECKED, RecordStatus.ARCHIVED]

    modules = []

    shift_qs = qs.filter(status__in=active_statuses + completed_statuses)
    shift_missing_qs = shift_qs.filter(
        status__in=[RecordStatus.DRAFT, RecordStatus.EXCEPTION, RecordStatus.PENDING_CONFIRM],
    ).filter(Q(shift_count=0) | Q(shift_evidence=''))
    shift_my_pending = shift_qs.filter(status__in=active_statuses, current_handler=user.username).count()
    modules.append(ModuleStatistics(
        module='shift',
        module_name='班次排班',
        pending=shift_qs.filter(status__in=[RecordStatus.DRAFT, RecordStatus.PENDING_CONFIRM]).count(),
        missing=shift_missing_qs.count(),
        completed=shift_qs.filter(status__in=completed_statuses).count(),
        my_pending=shift_my_pending,
        total=shift_qs.count(),
    ))

    attendance_qs = qs.filter(
        status__in=[RecordStatus.PENDING_CONFIRM, RecordStatus.PENDING_REVIEW,
                     RecordStatus.EXCEPTION, RecordStatus.RECHECKED, RecordStatus.ARCHIVED],
    )
    attendance_missing_qs = attendance_qs.filter(
        status__in=[RecordStatus.PENDING_CONFIRM, RecordStatus.EXCEPTION],
    ).filter(Q(attendance_count=0) | Q(attendance_evidence=''))
    attendance_my_pending = attendance_qs.filter(status__in=active_statuses, current_handler=user.username).count()
    modules.append(ModuleStatistics(
        module='attendance',
        module_name='考勤确认',
        pending=attendance_qs.filter(status__in=[RecordStatus.PENDING_CONFIRM, RecordStatus.PENDING_REVIEW]).count(),
        missing=attendance_missing_qs.count(),
        completed=attendance_qs.filter(status__in=completed_statuses).count(),
        my_pending=attendance_my_pending,
        total=attendance_qs.count(),
    ))

    register_missing_qs = qs.filter(
        status__in=[RecordStatus.DRAFT, RecordStatus.EXCEPTION, RecordStatus.PENDING_CONFIRM],
    ).filter(Q(shift_count=0) | Q(shift_evidence='') | Q(attendance_count=0) | Q(attendance_evidence=''))
    register_my_pending = qs.filter(status__in=active_statuses, current_handler=user.username).count()
    modules.append(ModuleStatistics(
        module='register',
        module_name='排班记录登记',
        pending=qs.filter(status__in=[RecordStatus.DRAFT, RecordStatus.PENDING_CONFIRM, RecordStatus.PENDING_REVIEW]).count(),
        missing=register_missing_qs.count(),
        completed=qs.filter(status__in=[RecordStatus.ARCHIVED]).count(),
        my_pending=register_my_pending,
        total=qs.count(),
    ))

    return modules


@api.get('/records', response=PaginatedResponse, tags=['排班记录'])
def list_records(request, query: Query[RecordListQuery], x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    qs = ScheduleRecord.objects.all()

    if query.module == 'shift':
        qs = qs.filter(
            status__in=[
                RecordStatus.DRAFT,
                RecordStatus.PENDING_CONFIRM,
                RecordStatus.PENDING_REVIEW,
                RecordStatus.EXCEPTION,
                RecordStatus.RECHECKED,
                RecordStatus.ARCHIVED,
            ]
        )
    elif query.module == 'attendance':
        qs = qs.filter(
            status__in=[
                RecordStatus.PENDING_CONFIRM,
                RecordStatus.PENDING_REVIEW,
                RecordStatus.EXCEPTION,
                RecordStatus.RECHECKED,
                RecordStatus.ARCHIVED,
            ]
        )

    if query.group == 'missing':
        qs = qs.filter(
            status__in=[RecordStatus.DRAFT, RecordStatus.EXCEPTION, RecordStatus.PENDING_CONFIRM],
        ).filter(
            Q(shift_count=0) | Q(shift_evidence='') | Q(attendance_count=0) | Q(attendance_evidence='')
        )
    elif query.group == 'pending':
        qs = qs.filter(
            status__in=[RecordStatus.DRAFT, RecordStatus.PENDING_CONFIRM, RecordStatus.PENDING_REVIEW, RecordStatus.EXCEPTION],
            current_handler=user.username,
        )
    elif query.group == 'completed':
        qs = qs.filter(
            status__in=[RecordStatus.RECHECKED, RecordStatus.ARCHIVED],
        )

    if query.status:
        qs = qs.filter(status=query.status)
    if query.store_name:
        qs = qs.filter(store_name__contains=query.store_name)
    if query.schedule_month:
        qs = qs.filter(schedule_month=query.schedule_month)

    if query.urgency:
        now = timezone.now()
        warning_days = getattr(settings, 'WARNING_DAYS', 1)
        warning_threshold = now + timedelta(days=warning_days)
        if query.urgency == 'overdue':
            qs = qs.filter(deadline__lt=now, deadline__isnull=False)
        elif query.urgency == 'warning':
            qs = qs.filter(deadline__gte=now, deadline__lte=warning_threshold, deadline__isnull=False)
        elif query.urgency == 'normal':
            qs = qs.filter(deadline__gt=warning_threshold, deadline__isnull=False)

    total = qs.count()
    offset = (query.page - 1) * query.page_size
    records = qs.order_by('-created_at')[offset:offset + query.page_size]

    items = []
    for r in records:
        items.append(serialize_record_list_item(r))

    return PaginatedResponse(
        total=total,
        page=query.page,
        page_size=query.page_size,
        items=items,
    )


@api.get('/records/{record_id}', response=ScheduleRecordDetail, tags=['排班记录'])
def get_record_detail(request, record_id: int, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    try:
        record = ScheduleRecord.objects.get(id=record_id)
    except ScheduleRecord.DoesNotExist:
        raise HttpError(404, '记录不存在')

    return serialize_record_detail(record)


@api.post('/records', response=ScheduleRecordDetail, tags=['排班记录'])
def create_record(request, data: ScheduleRecordCreate, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)

    allowed_roles = [Role.STORE_MANAGER, Role.REGISTRAR]
    check_role(user, allowed_roles, '创建排班记录')

    record = ScheduleRecord.objects.create(
        record_no=generate_record_no(),
        store_name=data.store_name,
        schedule_month=data.schedule_month,
        shift_count=data.shift_count or 0,
        shift_evidence=data.shift_evidence or '',
        attendance_count=data.attendance_count or 0,
        attendance_evidence=data.attendance_evidence or '',
        status=RecordStatus.DRAFT,
        created_by=user.username,
        created_by_name=user.real_name,
        current_handler=user.username,
        current_handler_name=user.real_name,
    )
    set_deadline(record)
    record.save()

    add_processing_record(record, 'create', '创建', user, '', RecordStatus.DRAFT, '', '店长建单')
    add_audit_note(record, 'create', f'由{user.real_name}创建排班记录', user)

    return serialize_record_detail(record)


@api.put('/records/{record_id}', response=ScheduleRecordDetail, tags=['排班记录'])
def update_record(request, record_id: int, data: ScheduleRecordUpdate, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    try:
        record = ScheduleRecord.objects.get(id=record_id)
    except ScheduleRecord.DoesNotExist:
        raise HttpError(404, '记录不存在')

    check_role(user, [Role.REGISTRAR, Role.STORE_MANAGER], '补正编辑')

    if record.status not in [RecordStatus.DRAFT, RecordStatus.EXCEPTION, RecordStatus.PENDING_CONFIRM]:
        raise HttpError(400, f'当前状态{STATUS_NAMES.get(record.status)}不允许编辑')

    check_handler(record, user, '补正编辑')

    changed_fields = []
    old_shift_count = record.shift_count
    old_shift_evidence = record.shift_evidence
    old_attendance_count = record.attendance_count
    old_attendance_evidence = record.attendance_evidence

    if data.shift_count is not None:
        if record.shift_count != data.shift_count:
            changed_fields.append(f'班次数量: {record.shift_count} → {data.shift_count}')
        record.shift_count = data.shift_count
    if data.shift_evidence is not None:
        if record.shift_evidence != data.shift_evidence:
            changed_fields.append(f'排班证据: {record.shift_evidence or "(空)"} → {data.shift_evidence or "(空)"}')
        record.shift_evidence = data.shift_evidence
    if data.attendance_count is not None:
        if record.attendance_count != data.attendance_count:
            changed_fields.append(f'考勤数量: {record.attendance_count} → {data.attendance_count}')
        record.attendance_count = data.attendance_count
    if data.attendance_evidence is not None:
        if record.attendance_evidence != data.attendance_evidence:
            changed_fields.append(f'考勤证据: {record.attendance_evidence or "(空)"} → {data.attendance_evidence or "(空)"}')
        record.attendance_evidence = data.attendance_evidence

    record.version += 1
    record.save()

    add_processing_record(
        record, 'update', '补正编辑', user,
        record.status, record.status,
        '', '补正排班记录信息'
    )

    if changed_fields:
        add_audit_note(
            record, '补正变更',
            f'{user.real_name} 补正了记录，变更内容：' + '；'.join(changed_fields),
            user
        )

    return serialize_record_detail(record)


@api.post('/records/{record_id}/submit', response=ScheduleRecordDetail, tags=['排班记录'])
def submit_record(request, record_id: int, data: ActionSubmit, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    try:
        record = ScheduleRecord.objects.get(id=record_id)
    except ScheduleRecord.DoesNotExist:
        raise HttpError(404, '记录不存在')

    check_version(record, data.version)

    from_status = record.status
    action_name = '提交'

    if record.status == RecordStatus.DRAFT:
        check_role(user, [Role.REGISTRAR, Role.STORE_MANAGER], action_name)
        check_handler(record, user, action_name)
        to_status = RecordStatus.PENDING_CONFIRM
        next_handler_role = Role.SUPERVISOR
        next_handler = User.objects.filter(role=next_handler_role).first()
        if next_handler:
            record.current_handler = next_handler.username
            record.current_handler_name = next_handler.real_name
        record.status = to_status
    elif record.status == RecordStatus.EXCEPTION:
        check_role(user, [Role.REGISTRAR], action_name)
        check_handler(record, user, action_name)
        to_status = RecordStatus.PENDING_REVIEW
        next_handler_role = Role.SUPERVISOR
        next_handler = User.objects.filter(role=next_handler_role).first()
        if next_handler:
            record.current_handler = next_handler.username
            record.current_handler_name = next_handler.real_name
        record.status = to_status
        action_name = '重新提交'
    elif record.status == RecordStatus.PENDING_CONFIRM:
        check_role(user, [Role.SUPERVISOR], action_name)
        check_handler(record, user, action_name)
        to_status = RecordStatus.PENDING_REVIEW
        next_handler_role = Role.REVIEWER
        next_handler = User.objects.filter(role=next_handler_role).first()
        if next_handler:
            record.current_handler = next_handler.username
            record.current_handler_name = next_handler.real_name
        record.status = to_status
        action_name = '审核通过'
    elif record.status == RecordStatus.RECHECKED:
        check_role(user, [Role.HEADQUARTERS_OPS, Role.REVIEWER], action_name)
        check_handler(record, user, action_name)
        to_status = RecordStatus.ARCHIVED
        record.current_handler = ''
        record.current_handler_name = ''
        record.status = to_status
        action_name = '归档'
    else:
        raise HttpError(400, f'当前状态{STATUS_NAMES.get(record.status)}不允许提交')

    if data.shift_count is not None:
        record.shift_count = data.shift_count
    if data.shift_evidence is not None:
        record.shift_evidence = data.shift_evidence
    if data.attendance_count is not None:
        record.attendance_count = data.attendance_count
    if data.attendance_evidence is not None:
        record.attendance_evidence = data.attendance_evidence

    missing = check_evidence_required(record, 'submit')
    if missing:
        add_audit_note(record, 'evidence_missing', f'资料缺失拦截: {", ".join(missing)}', user)
        raise HttpError(400, f'资料不完整，缺少：{", ".join(missing)}')

    if record.is_overdue:
        add_audit_note(record, 'overdue', '超期未处理拦截', user)
        raise HttpError(400, '该记录已超期，请先处理超期问题')

    record.last_opinion = data.opinion or ''
    record.last_operator = user.username
    record.last_operator_name = user.real_name
    record.version += 1
    record.save()

    add_processing_record(record, 'submit', action_name, user, from_status, to_status, data.opinion or '')
    add_audit_note(record, 'status_change', f'状态从{STATUS_NAMES.get(from_status, from_status)}变为{STATUS_NAMES.get(to_status, to_status)}', user)

    return serialize_record_detail(record)


@api.post('/records/{record_id}/return', response=ScheduleRecordDetail, tags=['排班记录'])
def return_record(request, record_id: int, data: ActionReturn, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    try:
        record = ScheduleRecord.objects.get(id=record_id)
    except ScheduleRecord.DoesNotExist:
        raise HttpError(404, '记录不存在')

    check_version(record, data.version)

    from_status = record.status
    action_name = '退回'

    if record.status == RecordStatus.PENDING_REVIEW:
        check_role(user, [Role.SUPERVISOR, Role.REVIEWER], action_name)
        check_handler(record, user, action_name)
        to_status = RecordStatus.EXCEPTION
        next_handler = User.objects.filter(role=Role.REGISTRAR).first()
        if next_handler:
            record.current_handler = next_handler.username
            record.current_handler_name = next_handler.real_name
    elif record.status == RecordStatus.PENDING_CONFIRM:
        check_role(user, [Role.SUPERVISOR], action_name)
        check_handler(record, user, action_name)
        to_status = RecordStatus.EXCEPTION
        next_handler = User.objects.filter(role=Role.REGISTRAR).first()
        if next_handler:
            record.current_handler = next_handler.username
            record.current_handler_name = next_handler.real_name
    elif record.status == RecordStatus.RECHECKED:
        check_role(user, [Role.HEADQUARTERS_OPS, Role.REVIEWER], action_name)
        check_handler(record, user, action_name)
        to_status = RecordStatus.EXCEPTION
        next_handler = User.objects.filter(role=Role.OPERATIONS_SUPERVISOR).first()
        if next_handler:
            record.current_handler = next_handler.username
            record.current_handler_name = next_handler.real_name
    else:
        raise HttpError(400, f'当前状态{STATUS_NAMES.get(record.status)}不允许退回')

    if data.shift_count is not None:
        record.shift_count = data.shift_count
    if data.shift_evidence is not None:
        record.shift_evidence = data.shift_evidence
    if data.attendance_count is not None:
        record.attendance_count = data.attendance_count
    if data.attendance_evidence is not None:
        record.attendance_evidence = data.attendance_evidence

    record.status = to_status
    record.last_opinion = data.opinion
    record.last_operator = user.username
    record.last_operator_name = user.real_name
    record.version += 1
    record.save()

    reason_type = data.reason_type or '资料不全'
    add_exception_reason(record, reason_type, data.opinion, user)
    add_processing_record(record, 'return', action_name, user, from_status, to_status, data.opinion, f'异常类型：{reason_type}')
    add_audit_note(record, 'status_change', f'状态从{STATUS_NAMES.get(from_status, from_status)}变为{STATUS_NAMES.get(to_status, to_status)}，原因：{data.opinion}', user)
    add_audit_note(record, 'exception', f'异常原因：{reason_type} - {data.opinion}', user)

    return serialize_record_detail(record)


@api.post('/records/{record_id}/recheck', response=ScheduleRecordDetail, tags=['排班记录'])
def recheck_record(request, record_id: int, data: ActionRecheck, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    try:
        record = ScheduleRecord.objects.get(id=record_id)
    except ScheduleRecord.DoesNotExist:
        raise HttpError(404, '记录不存在')

    check_version(record, data.version)
    check_status(record, [RecordStatus.EXCEPTION], '复查')
    check_role(user, [Role.OPERATIONS_SUPERVISOR, Role.REGISTRAR], '复查')
    check_handler(record, user, '复查')

    from_status = record.status

    if data.shift_count is not None:
        record.shift_count = data.shift_count
    if data.shift_evidence is not None:
        record.shift_evidence = data.shift_evidence
    if data.attendance_count is not None:
        record.attendance_count = data.attendance_count
    if data.attendance_evidence is not None:
        record.attendance_evidence = data.attendance_evidence

    missing = check_evidence_required(record, 'recheck')
    if missing:
        add_audit_note(record, 'evidence_missing', f'复查资料缺失: {", ".join(missing)}', user)
        raise HttpError(400, f'复查资料不完整，缺少：{", ".join(missing)}')

    record.status = RecordStatus.RECHECKED
    record.last_opinion = data.opinion or ''
    record.last_operator = user.username
    record.last_operator_name = user.real_name

    next_handler = User.objects.filter(role__in=[Role.HEADQUARTERS_OPS, Role.REVIEWER]).first()
    if next_handler:
        record.current_handler = next_handler.username
        record.current_handler_name = next_handler.real_name

    record.version += 1
    record.save()

    for er in record.exception_reasons.filter(is_resolved=False):
        er.is_resolved = True
        er.resolved_at = timezone.now()
        er.save()

    add_processing_record(record, 'recheck', '复查', user, from_status, RecordStatus.RECHECKED, data.opinion or '')
    add_audit_note(record, 'status_change', f'状态从{STATUS_NAMES.get(from_status)}变为{STATUS_NAMES.get(RecordStatus.RECHECKED)}', user)
    add_audit_note(record, 'recheck', '营运督导推进复查完成', user)

    return serialize_record_detail(record)


@api.post('/records/{record_id}/archive', response=ScheduleRecordDetail, tags=['排班记录'])
def archive_record(request, record_id: int, data: ActionArchive, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    try:
        record = ScheduleRecord.objects.get(id=record_id)
    except ScheduleRecord.DoesNotExist:
        raise HttpError(404, '记录不存在')

    check_version(record, data.version)
    check_status(record, [RecordStatus.RECHECKED, RecordStatus.PENDING_REVIEW], '归档')
    check_role(user, [Role.REVIEWER, Role.HEADQUARTERS_OPS], '归档')
    check_handler(record, user, '归档')

    from_status = record.status
    record.status = RecordStatus.ARCHIVED
    record.last_opinion = data.opinion or ''
    record.last_operator = user.username
    record.last_operator_name = user.real_name
    record.current_handler = ''
    record.current_handler_name = ''
    record.version += 1
    record.save()

    add_processing_record(record, 'archive', '归档', user, from_status, RecordStatus.ARCHIVED, data.opinion or '')
    add_audit_note(record, 'status_change', f'状态从{STATUS_NAMES.get(from_status)}变为{STATUS_NAMES.get(RecordStatus.ARCHIVED)}，总部运营复核归档', user)

    return serialize_record_detail(record)


@api.post('/records/batch', response=List[BatchResultItem], tags=['排班记录'])
def batch_action(request, data: BatchActionRequest, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    results = []

    for record_id in data.record_ids:
        try:
            record = ScheduleRecord.objects.get(id=record_id)
        except ScheduleRecord.DoesNotExist:
            results.append(BatchResultItem(
                id=record_id,
                record_no=f'未知({record_id})',
                success=False,
                message='记录不存在',
            ))
            continue

        try:
            if data.action == 'submit':
                if record.status == RecordStatus.DRAFT:
                    check_role(user, [Role.REGISTRAR, Role.STORE_MANAGER], '批量提交')
                    if record.current_handler and record.current_handler != user.username:
                        raise Exception('不是当前处理人')
                    missing = check_evidence_required(record, 'submit')
                    if missing:
                        add_audit_note(record, 'batch_evidence_missing', f'批量提交资料缺失: {", ".join(missing)}', user)
                        raise Exception(f'资料不完整，缺少：{", ".join(missing)}')
                    if record.is_overdue:
                        add_audit_note(record, 'batch_overdue', '批量提交超期拦截', user)
                        raise Exception('记录已超期')
                    from_status = record.status
                    record.status = RecordStatus.PENDING_CONFIRM
                    next_handler = User.objects.filter(role=Role.SUPERVISOR).first()
                    if next_handler:
                        record.current_handler = next_handler.username
                        record.current_handler_name = next_handler.real_name
                    record.version += 1
                    record.save()
                    add_processing_record(record, 'batch_submit', '批量提交', user, from_status, record.status, data.opinion or '')
                    results.append(BatchResultItem(id=record.id, record_no=record.record_no, success=True, message='提交成功'))
                else:
                    results.append(BatchResultItem(id=record.id, record_no=record.record_no, success=False, message=f'状态{STATUS_NAMES.get(record.status)}不允许提交'))

            elif data.action == 'return':
                if record.status in [RecordStatus.PENDING_CONFIRM, RecordStatus.PENDING_REVIEW]:
                    check_role(user, [Role.SUPERVISOR, Role.REVIEWER], '批量退回')
                    if record.current_handler and record.current_handler != user.username:
                        raise Exception('不是当前处理人')
                    from_status = record.status
                    record.status = RecordStatus.EXCEPTION
                    next_handler = User.objects.filter(role=Role.REGISTRAR).first()
                    if next_handler:
                        record.current_handler = next_handler.username
                        record.current_handler_name = next_handler.real_name
                    record.last_opinion = data.opinion or '批量退回'
                    record.last_operator = user.username
                    record.last_operator_name = user.real_name
                    record.version += 1
                    record.save()
                    add_exception_reason(record, '批量审核异常', data.opinion or '批量退回', user)
                    add_processing_record(record, 'batch_return', '批量退回', user, from_status, record.status, data.opinion or '')
                    add_audit_note(record, 'batch_return', f'批量退回，原因：{data.opinion}', user)
                    results.append(BatchResultItem(id=record.id, record_no=record.record_no, success=True, message='退回成功'))
                else:
                    results.append(BatchResultItem(id=record.id, record_no=record.record_no, success=False, message=f'状态{STATUS_NAMES.get(record.status)}不允许退回'))

            elif data.action == 'archive':
                if record.status in [RecordStatus.RECHECKED, RecordStatus.PENDING_REVIEW]:
                    check_role(user, [Role.REVIEWER, Role.HEADQUARTERS_OPS], '批量归档')
                    if record.current_handler and record.current_handler != user.username:
                        raise Exception('不是当前处理人')
                    from_status = record.status
                    record.status = RecordStatus.ARCHIVED
                    record.current_handler = ''
                    record.current_handler_name = ''
                    record.last_opinion = data.opinion or '批量归档'
                    record.last_operator = user.username
                    record.last_operator_name = user.real_name
                    record.version += 1
                    record.save()
                    add_processing_record(record, 'batch_archive', '批量归档', user, from_status, record.status, data.opinion or '')
                    results.append(BatchResultItem(id=record.id, record_no=record.record_no, success=True, message='归档成功'))
                else:
                    results.append(BatchResultItem(id=record.id, record_no=record.record_no, success=False, message=f'状态{STATUS_NAMES.get(record.status)}不允许归档'))

            elif data.action == 'overdue_process':
                if record.is_overdue:
                    check_role(user, [Role.OPERATIONS_SUPERVISOR, Role.HEADQUARTERS_OPS], '批量超期处理')
                    add_audit_note(record, 'overdue_process', '超期批量推进处理', user)
                    results.append(BatchResultItem(id=record.id, record_no=record.record_no, success=False, message='超期记录需逐条补正，不允许批量推进'))
                else:
                    results.append(BatchResultItem(id=record.id, record_no=record.record_no, success=False, message='记录未超期'))
            else:
                results.append(BatchResultItem(id=record.id, record_no=record.record_no, success=False, message=f'不支持的操作：{data.action}'))

        except HttpError as e:
            results.append(BatchResultItem(id=record.id, record_no=record.record_no, success=False, message=str(e)))
        except Exception as e:
            results.append(BatchResultItem(id=record.id, record_no=record.record_no, success=False, message=str(e)))

    return results


@api.get('/records/{record_id}/processing-records', response=List[ProcessingRecordSchema], tags=['排班记录'])
def get_processing_records(request, record_id: int, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    try:
        record = ScheduleRecord.objects.get(id=record_id)
    except ScheduleRecord.DoesNotExist:
        raise HttpError(404, '记录不存在')
    return list(record.processing_records.all())


@api.get('/records/{record_id}/audit-notes', response=List[AuditNoteSchema], tags=['排班记录'])
def get_audit_notes(request, record_id: int, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    try:
        record = ScheduleRecord.objects.get(id=record_id)
    except ScheduleRecord.DoesNotExist:
        raise HttpError(404, '记录不存在')
    return list(record.audit_notes.all())


@api.get('/records/{record_id}/exception-reasons', response=List[ExceptionReasonSchema], tags=['排班记录'])
def get_exception_reasons(request, record_id: int, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    try:
        record = ScheduleRecord.objects.get(id=record_id)
    except ScheduleRecord.DoesNotExist:
        raise HttpError(404, '记录不存在')
    return list(record.exception_reasons.all())


@api.get('/records/{record_id}/attachments', response=List[AttachmentSchema], tags=['排班记录'])
def get_attachments(request, record_id: int, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    try:
        record = ScheduleRecord.objects.get(id=record_id)
    except ScheduleRecord.DoesNotExist:
        raise HttpError(404, '记录不存在')
    return list(record.attachments.all())


def compute_missing_fields(record) -> List[str]:
    missing = []
    if record.shift_count <= 0:
        missing.append('班次排班数量')
    if not record.shift_evidence:
        missing.append('班次排班证据')
    if record.attendance_count <= 0:
        missing.append('考勤确认数量')
    if not record.attendance_evidence:
        missing.append('考勤确认证据')
    return missing


def compute_available_actions(user: User, record: ScheduleRecord) -> List[dict]:
    actions = []
    is_handler = not record.current_handler or record.current_handler == user.username
    status = record.status
    role = user.role

    can_edit = False
    if status in [RecordStatus.DRAFT, RecordStatus.EXCEPTION, RecordStatus.PENDING_CONFIRM] and is_handler:
        if role in [Role.REGISTRAR, Role.STORE_MANAGER]:
            can_edit = True

    if status == RecordStatus.DRAFT and is_handler and role in [Role.REGISTRAR, Role.STORE_MANAGER]:
        actions.append({
            'action': 'submit',
            'action_name': '提交',
            'action_type': 'primary',
            'description': '提交排班记录进入待确认',
            'require_opinion': False,
            'require_reason_type': False,
            'is_primary': True,
        })
    elif status == RecordStatus.EXCEPTION and is_handler and role in [Role.REGISTRAR]:
        actions.append({
            'action': 'submit',
            'action_name': '重新提交',
            'action_type': 'primary',
            'description': '补正后重新提交审核',
            'require_opinion': False,
            'require_reason_type': False,
            'is_primary': True,
        })
    elif status == RecordStatus.PENDING_CONFIRM and is_handler and role in [Role.SUPERVISOR]:
        actions.append({
            'action': 'submit',
            'action_name': '审核通过',
            'action_type': 'primary',
            'description': '主管审核通过进入待复核',
            'require_opinion': False,
            'require_reason_type': False,
            'is_primary': True,
        })
    elif status == RecordStatus.RECHECKED and is_handler and role in [Role.HEADQUARTERS_OPS, Role.REVIEWER]:
        actions.append({
            'action': 'submit',
            'action_name': '复核通过',
            'action_type': 'primary',
            'description': '总部复核通过归档',
            'require_opinion': False,
            'require_reason_type': False,
            'is_primary': True,
        })

    if status == RecordStatus.PENDING_CONFIRM and is_handler and role in [Role.SUPERVISOR]:
        actions.append({
            'action': 'return',
            'action_name': '退回',
            'action_type': 'danger',
            'description': '审核不通过退回补正',
            'require_opinion': True,
            'require_reason_type': True,
            'is_primary': False,
        })
    elif status == RecordStatus.PENDING_REVIEW and is_handler and role in [Role.SUPERVISOR, Role.REVIEWER]:
        actions.append({
            'action': 'return',
            'action_name': '退回',
            'action_type': 'danger',
            'description': '复核不通过退回补正',
            'require_opinion': True,
            'require_reason_type': True,
            'is_primary': False,
        })
    elif status == RecordStatus.RECHECKED and is_handler and role in [Role.HEADQUARTERS_OPS, Role.REVIEWER]:
        actions.append({
            'action': 'return',
            'action_name': '退回',
            'action_type': 'danger',
            'description': '归档前复核不通过退回补正',
            'require_opinion': True,
            'require_reason_type': True,
            'is_primary': False,
        })

    if status == RecordStatus.EXCEPTION and is_handler and role in [Role.OPERATIONS_SUPERVISOR, Role.REGISTRAR]:
        actions.append({
            'action': 'recheck',
            'action_name': '复查',
            'action_type': 'warning',
            'description': '营运督导复查异常记录',
            'require_opinion': False,
            'require_reason_type': False,
            'is_primary': True,
        })

    if status in [RecordStatus.RECHECKED, RecordStatus.PENDING_REVIEW] and is_handler and role in [Role.REVIEWER, Role.HEADQUARTERS_OPS]:
        actions.append({
            'action': 'archive',
            'action_name': '归档',
            'action_type': 'success',
            'description': '复核完成归档',
            'require_opinion': False,
            'require_reason_type': False,
            'is_primary': False,
        })

    return actions


@api.get('/records/{record_id}/actions', response=RecordActionsResponse, tags=['排班记录'])
def get_record_actions(request, record_id: int, x_user_username: str = Header(None)):
    user = get_current_user(x_user_username)
    try:
        record = ScheduleRecord.objects.get(id=record_id)
    except ScheduleRecord.DoesNotExist:
        raise HttpError(404, '记录不存在')

    actions = compute_available_actions(user, record)
    missing = compute_missing_fields(record)
    is_handler = not record.current_handler or record.current_handler == user.username
    can_edit = (
        record.status in [RecordStatus.DRAFT, RecordStatus.EXCEPTION, RecordStatus.PENDING_CONFIRM]
        and is_handler
        and user.role in [Role.REGISTRAR, Role.STORE_MANAGER]
    )

    return RecordActionsResponse(
        record_id=record.id,
        status=record.status,
        status_name=STATUS_NAMES.get(record.status, record.status),
        current_handler=record.current_handler,
        current_handler_name=record.current_handler_name,
        version=record.version,
        is_overdue=record.is_overdue,
        can_edit=can_edit,
        available_actions=[ActionOption(**a) for a in actions],
        missing_fields=missing,
    )
