from datetime import datetime, timedelta
from decimal import Decimal
from typing import List, Optional
import json
import io
import csv

from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.db.models import Q, Count
from ninja import NinjaAPI, File, Form, Schema
from ninja.files import UploadedFile
from ninja.errors import HttpError
from openpyxl import Workbook

from .models import (
    User, FishingTask, Attachment, ProcessingRecord,
    AuditNote, ExceptionReason, Notification
)
from .schemas import (
    UserSchema, LoginSchema, LoginResponse,
    FishingTaskSchema, FishingTaskCreateSchema, FishingTaskUpdateSchema,
    FishingTaskListResponse, VerifySchema, ReturnSchema, CorrectSchema,
    ResubmitSchema, ConfirmSchema, BatchImportResponse,
    StatisticsSchema, NotificationSchema, StageUpdateSchema,
    AttachmentSchema, ProcessingRecordSchema, DiffFieldSchema
)

api = NinjaAPI(title='水产养殖基地-批量导入后校验捕捞任务系统', version='1.0.0')

STATUS_LABELS = {
    'pending_verify': '待核验',
    'verify_failed': '核验失败',
    'verify_completed': '核验完成',
}

STAGE_LABELS = {
    'booking': '捕捞预约',
    'sorting': '分拣入库',
    'sales': '销售交接',
}

SOURCE_LABELS = {
    'online': '线上录入',
    'import': '批量导入',
}

ROLE_LABELS = {
    'pond_admin': '塘口管理员',
    'water_engineer': '水质工程师',
    'base_manager': '基地负责人',
}

ACTION_LABELS = {
    'submit': '提交',
    'verify_pass': '核验通过',
    'verify_fail': '核验失败',
    'return': '退回',
    'correct': '补正',
    'resubmit': '重新提交',
    'confirm': '确认完成',
    'stage_booking_to_sorting': '推进至分拣入库',
    'stage_sorting_to_sales': '推进至销售交接',
    'stage_change': '阶段推进',
}


def _get_user_from_token(request):
    token = request.headers.get('Authorization', '').replace('Bearer ', '')
    if not token:
        return None
    try:
        user_id = int(token.split(':')[0])
        return User.objects.filter(id=user_id).first()
    except Exception:
        return None


def _require_user(request):
    user = _get_user_from_token(request)
    if not user:
        raise HttpError(401, '未登录或登录已过期')
    return user


def _enrich_user(u):
    data = UserSchema.model_validate(u).model_dump()
    data['role_label'] = ROLE_LABELS.get(u.role, u.role)
    return data


def _enrich_task(task):
    base_fields = [
        'id', 'task_no', 'pond_no', 'fish_species',
        'plan_weight', 'actual_weight', 'plan_date', 'actual_date',
        'operator', 'status', 'stage', 'source',
        'sorting_weight', 'sorting_date', 'sorting_operator',
        'sales_weight', 'sales_date', 'sales_operator', 'buyer_name',
        'created_by_id', 'created_at', 'updated_at', 'import_snapshot'
    ]
    data = {}
    for f in base_fields:
        data[f] = getattr(task, f, None)
    data['status_label'] = STATUS_LABELS.get(task.status, task.status)
    data['stage_label'] = STAGE_LABELS.get(task.stage, task.stage)
    data['source_label'] = SOURCE_LABELS.get(task.source, task.source)
    data['created_by_name'] = task.created_by.username if task.created_by else ''

    att_qs = task.attachments.all()
    attachments = []
    for att in att_qs:
        att_data = AttachmentSchema.model_validate(att, from_attributes=True).model_dump()
        attachments.append(att_data)
    data['attachments'] = attachments

    rec_qs = task.processing_records.all()
    records = []
    for rec in rec_qs:
        rec_data = ProcessingRecordSchema.model_validate(rec, from_attributes=True).model_dump()
        rec_data['action_label'] = ACTION_LABELS.get(rec.action, rec.action)
        rec_data['operator_name'] = rec.operator.username if rec.operator else ''
        rec_data['operator_role_label'] = ROLE_LABELS.get(rec.operator_role, rec.operator_role or '')
        records.append(rec_data)
    data['processing_records'] = records

    note_qs = task.audit_notes.all()
    audit_notes = []
    for note in note_qs:
        note_data = {
            'id': note.id,
            'content': note.content,
            'operator_id': note.operator_id,
            'operator_name': note.operator.username if note.operator else '',
            'created_at': note.created_at,
        }
        audit_notes.append(note_data)
    data['audit_notes'] = audit_notes

    exc_qs = task.exception_reasons.all()
    exception_reasons = []
    for exc in exc_qs:
        exc_data = {
            'id': exc.id,
            'reason_type': exc.reason_type,
            'description': exc.description,
            'correct_reason': exc.correct_reason,
            'return_opinion': exc.return_opinion,
            'previous_handler_result': exc.previous_handler_result,
            'operator_id': exc.operator_id,
            'operator_name': exc.operator.username if exc.operator else '',
            'created_at': exc.created_at,
        }
        exception_reasons.append(exc_data)
    data['exception_reasons'] = exception_reasons

    diffs = task.get_diff_fields()
    data['diff_fields'] = diffs
    data['has_diff'] = len(diffs) > 0

    return data


def _create_processing_record(task, action, user, remark=None, prev_handler_result=None,
                               from_status=None, to_status=None, from_stage=None, to_stage=None):
    return ProcessingRecord.objects.create(
        task=task,
        action=action,
        from_status=from_status,
        to_status=to_status,
        from_stage=from_stage,
        to_stage=to_stage,
        operator=user,
        operator_role=user.role,
        remark=remark,
        previous_handler_result=prev_handler_result,
    )


def _notify_users(users, title, content, task=None):
    for u in users:
        Notification.objects.create(user=u, title=title, content=content, task=task)


def _get_related_users(task):
    pond_admins = User.objects.filter(role='pond_admin')
    water_engineers = User.objects.filter(role='water_engineer')
    base_managers = User.objects.filter(role='base_manager')
    return pond_admins, water_engineers, base_managers


@api.post('/auth/login', response=LoginResponse)
def login(request, payload: LoginSchema):
    user = User.objects.filter(username=payload.username).first()
    if not user or not user.check_password(payload.password):
        raise HttpError(401, '用户名或密码错误')
    token = f'{user.id}:{user.username}:{int(datetime.now().timestamp())}'
    return {'user': _enrich_user(user), 'token': token}


@api.get('/auth/me', response=UserSchema)
def get_me(request):
    user = _require_user(request)
    return _enrich_user(user)


@api.get('/tasks', response=FishingTaskListResponse)
def list_tasks(
    request,
    status: Optional[str] = None,
    stage: Optional[str] = None,
    source: Optional[str] = None,
    keyword: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
):
    user = _require_user(request)
    qs = FishingTask.objects.select_related('created_by').prefetch_related(
        'attachments', 'processing_records', 'audit_notes', 'exception_reasons'
    ).all()

    if status:
        qs = qs.filter(status=status)
    if stage:
        qs = qs.filter(stage=stage)
    if source:
        qs = qs.filter(source=source)
    if keyword:
        qs = qs.filter(
            Q(task_no__icontains=keyword) |
            Q(pond_no__icontains=keyword) |
            Q(fish_species__icontains=keyword)
        )

    if user.role == 'pond_admin':
        pass
    elif user.role == 'water_engineer':
        qs = qs.filter(status__in=['pending_verify', 'verify_failed'])
    elif user.role == 'base_manager':
        qs = qs.filter(status__in=['pending_verify', 'verify_failed', 'verify_completed'])

    total = qs.count()
    offset = (page - 1) * page_size
    items = [_enrich_task(t) for t in qs[offset:offset + page_size]]
    return {'items': items, 'total': total}


@api.post('/tasks', response=FishingTaskSchema)
def create_task(request, payload: FishingTaskCreateSchema):
    user = _require_user(request)
    if user.role not in ['pond_admin']:
        raise HttpError(403, '只有塘口管理员可以创建捕捞任务')

    task_no = f'FB{datetime.now().strftime("%Y%m%d%H%M%S")}'
    task = FishingTask.objects.create(
        task_no=task_no,
        pond_no=payload.pond_no,
        fish_species=payload.fish_species,
        plan_weight=payload.plan_weight,
        plan_date=payload.plan_date,
        operator=payload.operator,
        source=payload.source,
        created_by=user,
    )
    _create_processing_record(task, 'submit', user, remark='创建捕捞任务', to_status=task.status, to_stage=task.stage)
    _, water_engineers, _ = _get_related_users(task)
    _notify_users(water_engineers, f'新捕捞任务待核验：{task_no}', f'塘口 {task.pond_no} 的{task.fish_species}捕捞任务已提交，请核验', task)
    return _enrich_task(task)


@api.post('/tasks/verify', response=FishingTaskListResponse)
@api.post('/tasks/ops/verify', response=FishingTaskListResponse)
@api.post('/tasks/actions/verify', response=FishingTaskListResponse)
def verify_tasks(request, payload: VerifySchema):
    user = _require_user(request)
    if user.role not in ['water_engineer', 'base_manager']:
        raise HttpError(403, '无权核验任务')

    results = []
    for tid in payload.task_ids:
        task = FishingTask.objects.filter(id=tid).first()
        if not task:
            continue
        if task.status != 'pending_verify':
            continue
        old_status = task.status
        old_stage = task.stage
        if payload.passed:
            task.status = 'verify_completed' if task.stage == 'sales' and user.role == 'base_manager' else 'pending_verify'
        else:
            task.status = 'verify_failed'
        task.save()

        verify_detail = f'{STAGE_LABELS.get(old_stage)}阶段核验{"通过" if payload.passed else "失败"}'
        if payload.remark:
            verify_detail += f'；意见：{payload.remark}'

        _create_processing_record(
            task,
            'verify_pass' if payload.passed else 'verify_fail',
            user,
            remark=verify_detail,
            from_status=old_status,
            to_status=task.status,
            from_stage=old_stage,
            to_stage=task.stage,
        )

        AuditNote.objects.create(
            task=task,
            content=f'核验{"通过" if payload.passed else "失败"}：{verify_detail}',
            operator=user,
        )

        if not payload.passed:
            ExceptionReason.objects.create(
                task=task,
                reason_type='核验失败',
                description=f'{STAGE_LABELS.get(old_stage)}阶段核验失败',
                return_opinion=payload.remark or '',
                operator=user,
            )

        _, _, base_managers = _get_related_users(task)
        pond_admins, _, _ = _get_related_users(task)
        if payload.passed:
            _notify_users(base_managers, f'任务核验通过：{task.task_no}', f'水质工程师已通过核验，请基地负责人确认销售交接', task)
        else:
            _notify_users(pond_admins, f'任务核验失败：{task.task_no}', f'核验意见：{payload.remark or "无"}，请补正后重新提交', task)
        results.append(_enrich_task(task))
    return {'items': results, 'total': len(results)}


@api.post('/tasks/return', response=FishingTaskSchema)
@api.post('/tasks/ops/return', response=FishingTaskSchema)
@api.post('/tasks/actions/return', response=FishingTaskSchema)
def return_task(request, payload: ReturnSchema):
    user = _require_user(request)
    if user.role not in ['water_engineer', 'base_manager']:
        raise HttpError(403, '无权退回任务')
    task = get_object_or_404(FishingTask, id=payload.task_id)
    old_status = task.status
    old_stage = task.stage
    task.status = 'verify_failed'
    task.save()

    return_detail = f'{STAGE_LABELS.get(old_stage)}阶段退回；退回意见：{payload.return_opinion}；上一处理人结果：{payload.previous_handler_result}'

    _create_processing_record(
        task, 'return', user,
        remark=return_detail,
        prev_handler_result=payload.previous_handler_result,
        from_status=old_status, to_status='verify_failed',
        from_stage=old_stage, to_stage=task.stage,
    )

    ExceptionReason.objects.create(
        task=task,
        reason_type='退回',
        description=f'{STAGE_LABELS.get(old_stage)}阶段任务被退回',
        return_opinion=payload.return_opinion,
        previous_handler_result=payload.previous_handler_result,
        operator=user,
    )

    AuditNote.objects.create(
        task=task,
        content=f'任务退回：{return_detail}',
        operator=user,
    )

    pond_admins, _, _ = _get_related_users(task)
    _notify_users(pond_admins, f'任务被退回：{task.task_no}', f'退回意见：{payload.return_opinion}，请补正', task)
    return _enrich_task(task)


@api.post('/tasks/correct', response=FishingTaskSchema)
@api.post('/tasks/ops/correct', response=FishingTaskSchema)
@api.post('/tasks/actions/correct', response=FishingTaskSchema)
def correct_task(request, payload: CorrectSchema):
    user = _require_user(request)
    if user.role != 'pond_admin':
        raise HttpError(403, '只有塘口管理员可以补正任务')
    task = get_object_or_404(FishingTask, id=payload.task_id)

    if task.status != 'verify_failed':
        raise HttpError(400, '只有核验失败状态的任务可以补正')

    data = payload.task_data.model_dump(exclude_unset=True)
    changed_fields = []
    for k, v in data.items():
        old_val = getattr(task, k, None)
        setattr(task, k, v)
        if str(old_val) != str(v):
            changed_fields.append(f'{k}：{old_val}→{v}')
    task.save()

    correct_detail = f'补正原因：{payload.correct_reason}；上一处理人结果：{payload.previous_handler_result}'
    if changed_fields:
        correct_detail += f'；修改字段：{"，".join(changed_fields)}'

    _create_processing_record(
        task, 'correct', user,
        remark=correct_detail,
        prev_handler_result=payload.previous_handler_result,
        from_status='verify_failed', to_status='verify_failed',
        from_stage=task.stage, to_stage=task.stage,
    )

    ExceptionReason.objects.create(
        task=task,
        reason_type='补正',
        description=f'{STAGE_LABELS.get(task.stage)}阶段任务补正，修改字段：{"，".join(changed_fields) if changed_fields else "无"}',
        correct_reason=payload.correct_reason,
        previous_handler_result=payload.previous_handler_result,
        operator=user,
    )

    AuditNote.objects.create(
        task=task,
        content=f'任务补正：{correct_detail}',
        operator=user,
    )

    return _enrich_task(task)


@api.post('/tasks/resubmit', response=FishingTaskSchema)
@api.post('/tasks/ops/resubmit', response=FishingTaskSchema)
@api.post('/tasks/actions/resubmit', response=FishingTaskSchema)
def resubmit_task(request, payload: ResubmitSchema):
    user = _require_user(request)
    if user.role != 'pond_admin':
        raise HttpError(403, '只有塘口管理员可以重新提交')
    task = get_object_or_404(FishingTask, id=payload.task_id)

    if task.status != 'verify_failed':
        raise HttpError(400, '只有核验失败状态的任务可以重新提交')

    if not payload.correct_reason or not payload.return_opinion or not payload.previous_handler_result:
        raise HttpError(400, '重新提交必须包含补正原因、退回意见和上一处理人结果')

    old_status = task.status
    old_stage = task.stage
    task.status = 'pending_verify'
    task.save()

    resubmit_detail = f'补正原因：{payload.correct_reason}；退回意见：{payload.return_opinion}；上一处理人结果：{payload.previous_handler_result}'

    _create_processing_record(
        task, 'resubmit', user,
        remark=resubmit_detail,
        prev_handler_result=payload.previous_handler_result,
        from_status=old_status, to_status='pending_verify',
        from_stage=old_stage, to_stage=task.stage,
    )

    ExceptionReason.objects.create(
        task=task,
        reason_type='重新提交',
        description=f'{STAGE_LABELS.get(old_stage)}阶段重新提交',
        correct_reason=payload.correct_reason,
        return_opinion=payload.return_opinion,
        previous_handler_result=payload.previous_handler_result,
        operator=user,
    )

    AuditNote.objects.create(
        task=task,
        content=f'任务重新提交：{resubmit_detail}',
        operator=user,
    )

    _, water_engineers, _ = _get_related_users(task)
    _notify_users(water_engineers, f'任务重新提交待核验：{task.task_no}', f'补正原因：{payload.correct_reason}', task)
    return _enrich_task(task)


@api.post('/tasks/confirm', response=FishingTaskSchema)
@api.post('/tasks/ops/confirm', response=FishingTaskSchema)
@api.post('/tasks/actions/confirm', response=FishingTaskSchema)
def confirm_task(request, payload: ConfirmSchema):
    user = _require_user(request)
    if user.role != 'base_manager':
        raise HttpError(403, '只有基地负责人可以确认')
    task = get_object_or_404(FishingTask, id=payload.task_id)

    if task.stage != 'sales':
        raise HttpError(400, '只有销售交接阶段可以确认完成')
    if task.status != 'pending_verify':
        raise HttpError(400, '只有待核验状态可以确认')

    missing_evidence = []
    if not task.sales_weight:
        missing_evidence.append('销售交接量')
    if not task.sales_date:
        missing_evidence.append('销售日期')
    if not task.sales_operator:
        missing_evidence.append('销售交接人')
    if not task.buyer_name:
        missing_evidence.append('收购方')
    if missing_evidence:
        raise HttpError(400, f'销售交接证据不完整，缺少：{"、".join(missing_evidence)}')

    old_status = task.status
    task.status = 'verify_completed'
    task.save()

    confirm_detail = f'销售交接确认：销售量{task.sales_weight}kg，收购方{task.buyer_name}，交接人{task.sales_operator}'

    _create_processing_record(
        task, 'confirm', user,
        remark=payload.remark or confirm_detail,
        from_status=old_status, to_status='verify_completed',
        to_stage=task.stage,
    )

    AuditNote.objects.create(
        task=task,
        content=f'基地负责人确认完成：{confirm_detail}' + (f'；备注：{payload.remark}' if payload.remark else ''),
        operator=user,
    )

    pond_admins, water_engineers, _ = _get_related_users(task)
    all_users = list(pond_admins) + list(water_engineers)
    _notify_users(all_users, f'任务已完成：{task.task_no}', f'基地负责人已确认，任务流转结束', task)
    return _enrich_task(task)


@api.post('/tasks/stage', response=FishingTaskSchema)
@api.post('/tasks/ops/stage', response=FishingTaskSchema)
@api.post('/tasks/actions/stage', response=FishingTaskSchema)
def update_task_stage(request, payload: StageUpdateSchema):
    user = _require_user(request)
    if user.role != 'pond_admin':
        raise HttpError(403, '只有塘口管理员可以推进阶段')

    task = get_object_or_404(FishingTask, id=payload.task_id)

    if task.status == 'verify_failed':
        raise HttpError(400, '核验失败状态只能补正、退回或重新提交，不能推进阶段')

    if task.status != 'pending_verify':
        raise HttpError(400, '只有待核验状态的任务可以推进阶段')

    old_stage = task.stage
    valid_stages = ['booking', 'sorting', 'sales']
    if payload.stage not in valid_stages:
        raise HttpError(400, '无效的阶段')

    current_idx = valid_stages.index(old_stage)
    target_idx = valid_stages.index(payload.stage)
    if target_idx <= current_idx:
        raise HttpError(400, '只能推进到下一阶段，不能倒退或停留在当前阶段')
    if target_idx > current_idx + 1:
        raise HttpError(400, '只能逐阶段推进，不能跨阶段')

    if payload.stage == 'sorting':
        if payload.sorting_weight is not None:
            task.sorting_weight = payload.sorting_weight
        if payload.sorting_date is not None:
            task.sorting_date = payload.sorting_date
        if payload.sorting_operator is not None:
            task.sorting_operator = payload.sorting_operator
    elif payload.stage == 'sales':
        if payload.sales_weight is not None:
            task.sales_weight = payload.sales_weight
        if payload.sales_date is not None:
            task.sales_date = payload.sales_date
        if payload.sales_operator is not None:
            task.sales_operator = payload.sales_operator
        if payload.buyer_name is not None:
            task.buyer_name = payload.buyer_name

    if payload.actual_weight is not None:
        task.actual_weight = payload.actual_weight
    if payload.actual_date is not None:
        task.actual_date = payload.actual_date
    if payload.operator is not None:
        task.operator = payload.operator

    old_status = task.status
    task.stage = payload.stage
    task.status = 'pending_verify'
    task.save()

    stage_detail_parts = [f'从{STAGE_LABELS.get(old_stage)}推进至{STAGE_LABELS.get(payload.stage)}']
    if payload.actual_weight is not None:
        stage_detail_parts.append(f'实际捕捞量：{payload.actual_weight}kg')
    if payload.stage == 'sorting' and payload.sorting_weight is not None:
        stage_detail_parts.append(f'分拣入库量：{payload.sorting_weight}kg')
        if payload.sorting_operator:
            stage_detail_parts.append(f'分拣操作人：{payload.sorting_operator}')
    if payload.stage == 'sales' and payload.sales_weight is not None:
        stage_detail_parts.append(f'销售交接量：{payload.sales_weight}kg')
        if payload.buyer_name:
            stage_detail_parts.append(f'收购方：{payload.buyer_name}')
        if payload.sales_operator:
            stage_detail_parts.append(f'销售交接人：{payload.sales_operator}')
    stage_remark = '；'.join(stage_detail_parts)

    stage_action = f'stage_{old_stage}_to_{payload.stage}'
    _create_processing_record(
        task, stage_action, user,
        remark=stage_remark,
        from_status=old_status, to_status='pending_verify',
        from_stage=old_stage, to_stage=payload.stage,
    )

    AuditNote.objects.create(
        task=task,
        content=f'阶段推进：{stage_remark}',
        operator=user,
    )

    _, water_engineers, base_managers = _get_related_users(task)
    notify_users = list(water_engineers) + list(base_managers)
    _notify_users(notify_users, f'任务进入{STAGE_LABELS.get(payload.stage)}阶段：{task.task_no}',
                  f'{STAGE_LABELS.get(old_stage)}已完成，已进入{STAGE_LABELS.get(payload.stage)}阶段，请核验', task)
    return _enrich_task(task)


@api.post('/tasks/batch-import', response=BatchImportResponse)
@api.post('/tasks/ops/batch-import', response=BatchImportResponse)
@api.post('/tasks/actions/batch-import', response=BatchImportResponse)
def batch_import(request, file: UploadedFile = File(...)):
    user = _require_user(request)
    if user.role != 'pond_admin':
        raise HttpError(403, '只有塘口管理员可以批量导入')

    content = file.read()
    success_items = []
    failed_items = []

    try:
        if file.name.endswith('.csv'):
            reader = csv.DictReader(io.StringIO(content.decode('utf-8')))
            rows = list(reader)
        else:
            from openpyxl import load_workbook
            wb = load_workbook(io.BytesIO(content))
            ws = wb.active
            headers = [cell.value for cell in ws[1]]
            rows = []
            for row in ws.iter_rows(min_row=2, values_only=True):
                rows.append(dict(zip(headers, row)))
    except Exception as e:
        raise HttpError(400, f'文件解析失败：{str(e)}')

    for idx, row in enumerate(rows):
        try:
            task_no = row.get('task_no') or f'FB{datetime.now().strftime("%Y%m%d%H%M%S")}{idx}'
            plan_date = row.get('plan_date')
            if isinstance(plan_date, str):
                plan_date = datetime.strptime(plan_date, '%Y-%m-%d').date()
            plan_weight = Decimal(str(row.get('plan_weight', 0)))

            snapshot = {
                'task_no': task_no,
                'pond_no': str(row.get('pond_no', '')),
                'fish_species': str(row.get('fish_species', '')),
                'plan_weight': str(plan_weight),
                'plan_date': plan_date.isoformat() if plan_date else None,
                'operator': str(row.get('operator', '')),
            }

            task = FishingTask.objects.create(
                task_no=task_no,
                pond_no=str(row.get('pond_no', '')),
                fish_species=str(row.get('fish_species', '')),
                plan_weight=plan_weight,
                plan_date=plan_date,
                operator=str(row.get('operator', '')),
                source='import',
                created_by=user,
                import_snapshot=snapshot,
            )
            _create_processing_record(task, 'submit', user, remark='批量导入创建', to_status=task.status, to_stage=task.stage)
            success_items.append(_enrich_task(task))
        except Exception as e:
            failed_items.append({'row': idx + 2, 'data': row, 'error': str(e)})

    _, water_engineers, _ = _get_related_users(None)
    if success_items:
        _notify_users(water_engineers, f'批量导入{len(success_items)}条捕捞任务',
                      f'塘口管理员批量导入了{len(success_items)}条任务，请核验')

    return {
        'success_count': len(success_items),
        'failed_count': len(failed_items),
        'success_items': success_items,
        'failed_items': failed_items,
    }


@api.get('/tasks/export/download')
@api.get('/tasks/ops/export/download')
@api.get('/tasks/actions/export/download')
def export_tasks(request, status: Optional[str] = None, stage: Optional[str] = None):
    user = _require_user(request)
    qs = FishingTask.objects.all()
    if status:
        qs = qs.filter(status=status)
    if stage:
        qs = qs.filter(stage=stage)

    wb = Workbook()
    ws = wb.active
    ws.title = '捕捞任务'
    headers = ['任务单号', '塘口号', '鱼种', '计划量(kg)', '实际量(kg)', '计划日期',
               '实际日期', '分拣量(kg)', '销售交接量(kg)', '收购方', '状态', '阶段', '来源', '创建人']
    ws.append(headers)
    for t in qs:
        ws.append([
            t.task_no, t.pond_no, t.fish_species,
            str(t.plan_weight) if t.plan_weight else '',
            str(t.actual_weight) if t.actual_weight else '',
            t.plan_date.isoformat() if t.plan_date else '',
            t.actual_date.isoformat() if t.actual_date else '',
            str(t.sorting_weight) if t.sorting_weight else '',
            str(t.sales_weight) if t.sales_weight else '',
            t.buyer_name or '',
            STATUS_LABELS.get(t.status, t.status),
            STAGE_LABELS.get(t.stage, t.stage),
            SOURCE_LABELS.get(t.source, t.source),
            t.created_by.username if t.created_by else '',
        ])

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    response = HttpResponse(buffer, content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    response['Content-Disposition'] = f'attachment; filename="fishing_tasks_{datetime.now().strftime("%Y%m%d%H%M%S")}.xlsx"'
    return response


@api.get('/tasks/{task_id}', response=FishingTaskSchema)
def get_task(request, task_id: int):
    _require_user(request)
    task = get_object_or_404(
        FishingTask.objects.select_related('created_by').prefetch_related(
            'attachments', 'processing_records', 'audit_notes', 'exception_reasons'
        ),
        id=task_id
    )
    return _enrich_task(task)


@api.put('/tasks/{task_id}', response=FishingTaskSchema)
def update_task(request, task_id: int, payload: FishingTaskUpdateSchema):
    user = _require_user(request)
    task = get_object_or_404(FishingTask, id=task_id)
    if user.role not in ['pond_admin', 'base_manager']:
        raise HttpError(403, '无权修改任务')

    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(task, k, v)
    task.save()
    return _enrich_task(task)


@api.get('/statistics', response=StatisticsSchema)
def get_statistics(request):
    _require_user(request)
    qs = FishingTask.objects.all()
    stats = StatisticsSchema(
        total=qs.count(),
        pending_verify=qs.filter(status='pending_verify').count(),
        verify_failed=qs.filter(status='verify_failed').count(),
        verify_completed=qs.filter(status='verify_completed').count(),
        booking=qs.filter(stage='booking').count(),
        sorting=qs.filter(stage='sorting').count(),
        sales=qs.filter(stage='sales').count(),
    )
    return stats


@api.get('/notifications', response=List[NotificationSchema])
def list_notifications(request, only_unread: bool = False):
    user = _require_user(request)
    qs = Notification.objects.filter(user=user)
    if only_unread:
        qs = qs.filter(is_read=False)
    return list(qs[:50])


@api.post('/notifications/{nid}/read')
def mark_notification_read(request, nid: int):
    user = _require_user(request)
    n = get_object_or_404(Notification, id=nid, user=user)
    n.is_read = True
    n.save()
    return {'ok': True}


@api.post('/tasks/{task_id}/audit-notes')
def add_audit_note(request, task_id: int, content: str = Form(...)):
    user = _require_user(request)
    task = get_object_or_404(FishingTask, id=task_id)
    note = AuditNote.objects.create(task=task, content=content, operator=user)
    return {'id': note.id, 'content': note.content, 'created_at': note.created_at}
