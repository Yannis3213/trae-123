from datetime import timedelta
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.db import transaction
from ninja import NinjaAPI, Query, Router
from ninja.security import HttpBearer
from typing import Optional, List

from .models import (
    User, ContractReview, Attachment, ProcessingRecord,
    AuditNote, ExceptionLog, Role, Status, Stage, EvidenceType, WarningStatus
)
from .schemas import (
    LoginRequest, LoginResponse, UserSchema, UserSimpleSchema,
    ContractReviewCreate, ContractReviewUpdate, ContractReviewSchema,
    ContractReviewListItem, ContractReviewListResponse,
    ProcessRequest, BatchProcessRequest, BatchProcessResponse, BatchResultItem,
    AssignRequest, StatisticsResponse, WarningQueueResponse, WarningQueueItem,
    ErrorResponse, UploadEvidenceRequest, AttachmentSchema, ErrorCode
)
from .auth import verify_password, create_access_token, get_user_from_token
from .permissions import (
    has_permission, can_process_contract, can_transition_status,
    can_view_contract, get_role_visible_stages, get_role_visible_statuses
)
from .validators import (
    validate_all, validate_evidence, validate_version,
    update_evidence_flags, update_warning_status, update_all_warning_statuses
)


api = NinjaAPI(
    title='合同审查单系统 API',
    version='1.0.0',
    description='法务服务中心-月底集中处理合同审查单系统',
    urls_namespace='contract'
)

auth_router = Router(tags=['认证'])
contract_router = Router(tags=['合同审查单'])
batch_router = Router(tags=['批量处理'])
statistics_router = Router(tags=['统计'])
warning_router = Router(tags=['预警队列'])
evidence_router = Router(tags=['证据管理'])


class AuthBearer(HttpBearer):
    def authenticate(self, request, token):
        user = get_user_from_token(token)
        if user:
            return user
        return None


auth = AuthBearer()


def serialize_user_simple(user):
    if not user:
        return None
    return UserSimpleSchema(
        id=user.id,
        username=user.username,
        role_name=user.get_role_display()
    )


def serialize_attachment(att):
    return AttachmentSchema(
        id=att.id,
        evidence_type=att.evidence_type,
        evidence_type_name=att.get_evidence_type_display(),
        file_name=att.file_name,
        file_size=att.file_size,
        uploaded_by=serialize_user_simple(att.uploaded_by),
        uploaded_at=att.uploaded_at,
        description=att.description,
        stage=att.stage
    )


def serialize_record(rec):
    return {
        'id': rec.id,
        'operator': serialize_user_simple(rec.operator),
        'operator_role': rec.operator_role,
        'operator_role_name': dict(Role.choices).get(rec.operator_role, rec.operator_role),
        'action': rec.action,
        'from_status': rec.from_status if rec.from_status else None,
        'from_status_name': dict(Status.choices).get(rec.from_status, None) if rec.from_status else None,
        'to_status': rec.to_status if rec.to_status else None,
        'to_status_name': dict(Status.choices).get(rec.to_status, None) if rec.to_status else None,
        'from_stage': rec.from_stage if rec.from_stage else None,
        'from_stage_name': dict(Stage.choices).get(rec.from_stage, None) if rec.from_stage else None,
        'to_stage': rec.to_stage if rec.to_stage else None,
        'to_stage_name': dict(Stage.choices).get(rec.to_stage, None) if rec.to_stage else None,
        'remarks': rec.remarks,
        'correction_content': rec.correction_content,
        'created_at': rec.created_at
    }


def serialize_audit_note(note):
    return {
        'id': note.id,
        'noted_by': serialize_user_simple(note.noted_by),
        'role_name': dict(Role.choices).get(note.role, note.role),
        'note_type': note.note_type,
        'content': note.content,
        'created_at': note.created_at
    }


def serialize_exception(exc):
    return {
        'id': exc.id,
        'exception_type': exc.exception_type,
        'error_code': exc.error_code,
        'message': exc.message,
        'operator': serialize_user_simple(exc.operator),
        'operator_role_name': dict(Role.choices).get(exc.operator_role, exc.operator_role) if exc.operator_role else None,
        'created_at': exc.created_at,
        'resolved': exc.resolved
    }


def serialize_contract_list(contract):
    warning_status = contract.warning_status
    return ContractReviewListItem(
        id=contract.id,
        contract_no=contract.contract_no,
        contract_name=contract.contract_name,
        party_a=contract.party_a,
        party_b=contract.party_b,
        amount=contract.amount,
        contract_type=contract.contract_type,
        status=contract.status,
        status_name=contract.get_status_display(),
        current_stage=contract.current_stage,
        current_stage_name=contract.get_current_stage_display(),
        current_handler_name=contract.current_handler.username if contract.current_handler else None,
        assigned_to_name=contract.assigned_to.username if contract.assigned_to else None,
        has_required_evidence=contract.has_required_evidence,
        deadline=contract.deadline,
        warning_status=warning_status,
        warning_status_name=dict(WarningStatus.choices).get(warning_status, warning_status),
        is_overdue=contract.is_overdue,
        is_approaching=contract.is_approaching,
        created_at=contract.created_at,
        version=contract.version
    )


def serialize_contract_detail(contract):
    warning_status = contract.warning_status
    return ContractReviewSchema(
        id=contract.id,
        contract_no=contract.contract_no,
        contract_name=contract.contract_name,
        party_a=contract.party_a,
        party_b=contract.party_b,
        amount=contract.amount,
        contract_type=contract.contract_type,
        status=contract.status,
        status_name=contract.get_status_display(),
        current_stage=contract.current_stage,
        current_stage_name=contract.get_current_stage_display(),
        current_handler=serialize_user_simple(contract.current_handler),
        assigned_to=serialize_user_simple(contract.assigned_to),
        review_entry_complete=contract.review_entry_complete,
        correction_complete=contract.correction_complete,
        archive_evidence_complete=contract.archive_evidence_complete,
        has_required_evidence=contract.has_required_evidence,
        deadline=contract.deadline,
        stage_deadline=contract.stage_deadline,
        warning_status=warning_status,
        warning_status_name=dict(WarningStatus.choices).get(warning_status, warning_status),
        is_overdue=contract.is_overdue,
        is_approaching=contract.is_approaching,
        version=contract.version,
        created_by=serialize_user_simple(contract.created_by),
        created_at=contract.created_at,
        updated_at=contract.updated_at,
        attachments=[serialize_attachment(a) for a in contract.attachments.all()],
        records=[serialize_record(r) for r in contract.records.all()],
        audit_notes=[serialize_audit_note(n) for n in contract.audit_notes.all()],
        exceptions=[serialize_exception(e) for e in contract.exceptions.all()]
    )


def create_record(contract, user, action, **kwargs):
    from_status = kwargs.get('from_status')
    to_status = kwargs.get('to_status')
    from_stage = kwargs.get('from_stage')
    to_stage = kwargs.get('to_stage')
    return ProcessingRecord.objects.create(
        contract=contract,
        operator=user,
        operator_role=user.role,
        action=action,
        from_status=from_status if from_status else None,
        to_status=to_status if to_status else None,
        from_stage=from_stage if from_stage else None,
        to_stage=to_stage if to_stage else None,
        remarks=kwargs.get('remarks', ''),
        correction_content=kwargs.get('correction_content', ''),
        ip_address=kwargs.get('ip_address', '')
    )


ACTION_LABELS = {
    'assign': '分派',
    'process': '办理',
    'correct': '补正',
    'review': '审核通过',
    'return': '退回',
    'archive': '归档',
    'final_review': '最终复核',
    'update_entry': '更新入口数据',
}


def get_action_label(action: str, is_batch: bool = False) -> str:
    label = ACTION_LABELS.get(action, action)
    return f'批量{label}' if is_batch else label


def calculate_target_state(action: str, contract: ContractReview, payload: ProcessRequest = None) -> tuple[Optional[Status], Optional[Stage]]:
    target_status = payload.target_status if payload else None
    target_stage = payload.target_stage if payload else None

    if action == 'assign':
        target_status = Status.ASSIGNED
        target_stage = Stage.OPINION_CORRECTION
    elif action == 'review':
        target_status = Status.REVIEWED
        target_stage = Stage.FINAL_ARCHIVE
    elif action == 'process':
        target_status = Status.REVIEWED
        target_stage = Stage.FINAL_ARCHIVE
    elif action == 'return':
        if contract.status == Status.ASSIGNED:
            target_status = Status.PENDING_ASSIGN
            target_stage = Stage.CONTRACT_REVIEW
        elif contract.status == Status.REVIEWED:
            target_status = Status.ASSIGNED
            target_stage = Stage.OPINION_CORRECTION
    elif action == 'archive':
        target_status = Status.REVIEWED
        target_stage = Stage.FINAL_ARCHIVE
    elif action == 'final_review':
        target_status = Status.REVIEWED
        target_stage = Stage.FINAL_ARCHIVE
    elif action == 'correct':
        target_status = contract.status
        target_stage = contract.current_stage

    return target_status, target_stage


class ActionResult:
    def __init__(self, success: bool, contract: ContractReview = None,
                 error_code: str = None, error_message: str = None):
        self.success = success
        self.contract = contract
        self.error_code = error_code
        self.error_message = error_message


def execute_contract_action(
    contract: ContractReview,
    user: User,
    action: str,
    version: int,
    payload: ProcessRequest = None,
    assignee: User = None,
    is_batch: bool = False,
) -> ActionResult:
    perm_ok, perm_msg = can_process_contract(user, contract, action)
    if not perm_ok:
        create_exception_log(
            contract, user, 'PERMISSION_PROCESS', ErrorCode.PERMISSION_DENIED, perm_msg
        )
        return ActionResult(False, error_code=ErrorCode.PERMISSION_DENIED, error_message=perm_msg)

    target_status, target_stage = calculate_target_state(action, contract, payload)

    if target_status and target_status != contract.status:
        trans_ok, trans_msg = can_transition_status(user, contract, target_status)
        if not trans_ok:
            create_exception_log(
                contract, user, 'STATUS_CONFLICT', ErrorCode.STATUS_CONFLICT, trans_msg
            )
            return ActionResult(False, error_code=ErrorCode.STATUS_CONFLICT, error_message=trans_msg)

    skip_deadline = action in ('return', 'correct')
    val_result = validate_all(
        contract, user, action,
        expected_version=version,
        target_stage=target_stage,
        target_status=target_status,
        skip_deadline=skip_deadline
    )
    if not val_result:
        create_exception_log(
            contract, user, val_result.error_code, val_result.error_code,
            val_result.error_message,
            request_data=f'action={action},version={version}'
        )
        return ActionResult(
            False,
            error_code=val_result.error_code,
            error_message=val_result.error_message
        )

    old_status = contract.status
    old_stage = contract.current_stage

    if target_status:
        contract.status = target_status
    if target_stage:
        contract.current_stage = target_stage

    if action == 'assign' and assignee:
        contract.assigned_to = assignee
        contract.current_handler = assignee
    elif action == 'return':
        pass
    elif action in ('review', 'process', 'archive', 'final_review'):
        contract.current_handler = user

    if payload and payload.evidence_complete is not None:
        from .permissions import STAGE_EVIDENCE_REQUIREMENTS
        stage_config = STAGE_EVIDENCE_REQUIREMENTS.get(contract.current_stage, {})
        field_name = stage_config.get('field')
        if field_name:
            setattr(contract, field_name, payload.evidence_complete)

    contract.version += 1
    update_evidence_flags(contract)
    update_warning_status(contract)
    contract.save()

    action_label = get_action_label(action, is_batch)
    remarks = payload.remarks if payload and payload.remarks else ''
    correction_content = payload.correction_content if payload and payload.correction_content else ''

    if action == 'assign' and assignee:
        remarks = f'分派给 [{assignee.username}] 处理。{remarks}'

    create_record(
        contract, user, action_label,
        from_status=old_status, to_status=contract.status,
        from_stage=old_stage, to_stage=contract.current_stage,
        remarks=remarks,
        correction_content=correction_content
    )

    if action in ('assign', 'review', 'archive', 'return'):
        audit_content = f'[{action_label}] 操作成功。'
        if old_status != contract.status:
            from .models import Status
            status_choices = dict(Status.choices)
            audit_content += f' 状态：{status_choices.get(old_status, old_status)} → {status_choices.get(contract.status, contract.status)}。'
        if old_stage != contract.current_stage:
            from .models import Stage
            stage_choices = dict(Stage.choices)
            audit_content += f' 阶段：{stage_choices.get(old_stage, old_stage)} → {stage_choices.get(contract.current_stage, contract.current_stage)}。'
        if remarks:
            audit_content += f' 备注：{remarks}'
        create_audit_note(contract, user, action_label, audit_content)

    return ActionResult(True, contract=contract)


def create_exception_log(contract, user, exception_type, error_code, message, request_data=''):
    return ExceptionLog.objects.create(
        contract=contract,
        operator=user,
        operator_role=user.role if user else '',
        exception_type=exception_type,
        error_code=error_code,
        message=message,
        request_data=request_data
    )


def create_audit_note(contract, user, note_type, content):
    return AuditNote.objects.create(
        contract=contract,
        noted_by=user,
        role=user.role if user else '',
        note_type=note_type,
        content=content
    )


@api.get('/health', tags=['系统'])
def health_check(request):
    return {'status': 'ok', 'time': timezone.now().isoformat()}


@auth_router.post('/login', response=LoginResponse)
def login(request, payload: LoginRequest):
    try:
        user = User.objects.get(username=payload.username, is_active=True)
    except User.DoesNotExist:
        return api.create_response(
            request,
            {'detail': '用户名或密码错误', 'error_code': ErrorCode.UNAUTHORIZED},
            status=401
        )

    if not verify_password(payload.password, user.password):
        create_exception_log(None, None, 'AUTH_FAILED', ErrorCode.UNAUTHORIZED,
                             f'登录失败：用户名[{payload.username}]密码错误',
                             request_data=f'username={payload.username}')
        return api.create_response(
            request,
            {'detail': '用户名或密码错误', 'error_code': ErrorCode.UNAUTHORIZED},
            status=401
        )

    access_token = create_access_token({'user_id': user.id, 'role': user.role})
    return LoginResponse(
        access_token=access_token,
        token_type='bearer',
        user=UserSchema(
            id=user.id,
            username=user.username,
            role=user.role,
            role_name=user.get_role_display(),
            department=user.department,
            phone=user.phone
        )
    )


@auth_router.get('/me', response=UserSchema, auth=auth)
def get_current_user(request):
    user = request.auth
    return UserSchema(
        id=user.id,
        username=user.username,
        role=user.role,
        role_name=user.get_role_display(),
        department=user.department,
        phone=user.phone
    )


@auth_router.get('/users', response=List[UserSimpleSchema], auth=auth)
def list_users(request, role: Optional[str] = None):
    users = User.objects.filter(is_active=True)
    if role and role in dict(Role.choices):
        users = users.filter(role=role)
    return [UserSimpleSchema(
        id=u.id,
        username=u.username,
        role_name=u.get_role_display()
    ) for u in users]


@contract_router.get('', response=ContractReviewListResponse, auth=auth)
def list_contracts(
    request,
    page: int = Query(1),
    page_size: int = Query(20),
    status: Optional[str] = None,
    current_stage: Optional[str] = None,
    warning_status: Optional[str] = None,
    has_required_evidence: Optional[bool] = None,
    keyword: Optional[str] = None,
    mine_only: bool = Query(False)
):
    user = request.auth
    update_all_warning_statuses()

    if not has_permission(user.role, 'view_list'):
        return api.create_response(
            request,
            {'detail': f'角色[{user.get_role_display()}]无权查看列表', 'error_code': ErrorCode.PERMISSION_DENIED},
            status=403
        )

    queryset = ContractReview.objects.all()

    visible_statuses = get_role_visible_statuses(user.role)
    if visible_statuses:
        queryset = queryset.filter(status__in=visible_statuses)

    visible_stages = get_role_visible_stages(user.role)
    if visible_stages:
        queryset = queryset.filter(current_stage__in=visible_stages)

    if mine_only:
        queryset = queryset.filter(current_handler=user) | queryset.filter(assigned_to=user) | queryset.filter(created_by=user)

    if status and status in dict(Status.choices):
        queryset = queryset.filter(status=status)

    if current_stage and current_stage in dict(Stage.choices):
        queryset = queryset.filter(current_stage=current_stage)

    if warning_status and warning_status in dict(WarningStatus.choices):
        now = timezone.now()
        if warning_status == WarningStatus.OVERDUE:
            queryset = queryset.filter(deadline__isnull=False, deadline__lt=now)
        elif warning_status == WarningStatus.APPROACHING:
            two_days_later = now + timedelta(days=2)
            queryset = queryset.filter(deadline__isnull=False, deadline__gte=now, deadline__lte=two_days_later)
        else:
            two_days_later = now + timedelta(days=2)
            queryset = queryset.filter(deadline__isnull=True) | queryset.filter(deadline__gt=two_days_later)

    if has_required_evidence is not None:
        queryset = queryset.filter(has_required_evidence=has_required_evidence)

    if keyword:
        queryset = queryset.filter(
            models.Q(contract_no__icontains=keyword) |
            models.Q(contract_name__icontains=keyword) |
            models.Q(party_a__icontains=keyword) |
            models.Q(party_b__icontains=keyword)
        )

    total = queryset.count()
    offset = (page - 1) * page_size
    items = queryset.select_related('current_handler', 'assigned_to', 'created_by')[offset:offset + page_size]

    stats = {
        'total': total,
        'pending_assign': queryset.filter(status=Status.PENDING_ASSIGN).count(),
        'assigned': queryset.filter(status=Status.ASSIGNED).count(),
        'reviewed': queryset.filter(status=Status.REVIEWED).count(),
        'missing_evidence': queryset.filter(has_required_evidence=False).count(),
    }

    return ContractReviewListResponse(
        items=[serialize_contract_list(c) for c in items],
        total=total,
        page=page,
        page_size=page_size,
        statistics=stats
    )


@contract_router.get('/{pk}', response=ContractReviewSchema, auth=auth)
def get_contract(request, pk: int):
    user = request.auth
    contract = get_object_or_404(ContractReview, pk=pk)
    update_warning_status(contract)

    if not can_view_contract(user, contract):
        create_exception_log(contract, user, 'PERMISSION_VIEW', ErrorCode.PERMISSION_DENIED,
                             f'用户[{user.username}]无权查看合同[{contract.contract_no}]')
        return api.create_response(
            request,
            {'detail': f'无权查看该合同审查单', 'error_code': ErrorCode.PERMISSION_DENIED,
             'contract_no': contract.contract_no},
            status=403
        )

    return serialize_contract_detail(contract)


@contract_router.post('', response=ContractReviewSchema, auth=auth)
@transaction.atomic
def create_contract(request, payload: ContractReviewCreate):
    user = request.auth

    if not has_permission(user.role, 'create'):
        create_exception_log(None, user, 'PERMISSION_CREATE', ErrorCode.PERMISSION_DENIED,
                             f'角色[{user.get_role_display()}]无权创建合同审查单')
        return api.create_response(
            request,
            {'detail': f'角色[{user.get_role_display()}]无权创建合同审查单', 'error_code': ErrorCode.PERMISSION_DENIED},
            status=403
        )

    if ContractReview.objects.filter(contract_no=payload.contract_no).exists():
        return api.create_response(
            request,
            {'detail': f'合同编号[{payload.contract_no}]已存在', 'error_code': '40900'},
            status=409
        )

    contract = ContractReview.objects.create(
        **payload.model_dump(exclude_unset=True),
        created_by=user,
        current_handler=user,
        status=Status.PENDING_ASSIGN,
        current_stage=Stage.CONTRACT_REVIEW
    )

    create_record(contract, user, '创建合同审查单', to_status=contract.status, to_stage=contract.current_stage,
                  remarks='系统入口：法务服务中心-月底集中处理合同审查单系统')

    return serialize_contract_detail(contract)


@contract_router.put('/{pk}', response=ContractReviewSchema, auth=auth)
@transaction.atomic
def update_contract(request, pk: int, payload: ContractReviewUpdate):
    user = request.auth
    contract = get_object_or_404(ContractReview, pk=pk)

    if not has_permission(user.role, 'update_entry'):
        return api.create_response(
            request,
            {'detail': f'角色[{user.get_role_display()}]无权修改', 'error_code': ErrorCode.PERMISSION_DENIED,
             'contract_no': contract.contract_no},
            status=403
        )

    if contract.status != Status.PENDING_ASSIGN:
        return api.create_response(
            request,
            {'detail': '只有待分派状态的单据可以修改基本信息', 'error_code': ErrorCode.STATUS_CONFLICT,
             'contract_no': contract.contract_no},
            status=409
        )

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(contract, field, value)

    contract.version += 1
    contract.save()

    create_record(contract, user, '修改入口数据', remarks=f'修改字段：{list(payload.model_dump(exclude_unset=True).keys())}')

    return serialize_contract_detail(contract)


@contract_router.post('/{pk}/process', response=ContractReviewSchema, auth=auth)
@transaction.atomic
def process_contract(request, pk: int, payload: ProcessRequest):
    user = request.auth
    contract = get_object_or_404(ContractReview, pk=pk)

    result = execute_contract_action(
        contract, user, payload.action, payload.version, payload=payload)

    if not result.success:
        status_code = 403 if result.error_code == ErrorCode.PERMISSION_DENIED else 422
        if result.error_code == ErrorCode.STATUS_CONFLICT:
            status_code = 409
        return api.create_response(
            request,
            {'detail': result.error_message, 'error_code': result.error_code,
             'contract_no': contract.contract_no},
            status=status_code
        )

    return serialize_contract_detail(result.contract)


@contract_router.post('/{pk}/assign', response=ContractReviewSchema, auth=auth)
@transaction.atomic
def assign_contract(request, pk: int, payload: ProcessRequest):
    user = request.auth
    contract = get_object_or_404(ContractReview, pk=pk)

    if not payload.assignee_id:
        return api.create_response(
            request,
            {'detail': '请指定指派人', 'error_code': '40001', 'contract_no': contract.contract_no},
            status=400
        )

    try:
        assignee = User.objects.get(pk=payload.assignee_id)
    except User.DoesNotExist:
        return api.create_response(
            request,
            {'detail': '指派人不存在', 'error_code': '40400', 'contract_no': contract.contract_no},
            status=404
        )

    result = execute_contract_action(
        contract, user, 'assign', payload.version, payload=payload, assignee=assignee)

    if not result.success:
        status_code = 403 if result.error_code == ErrorCode.PERMISSION_DENIED else 422
        if result.error_code == ErrorCode.STATUS_CONFLICT:
            status_code = 409
        return api.create_response(
            request,
            {'detail': result.error_message, 'error_code': result.error_code,
             'contract_no': contract.contract_no},
            status=status_code
        )

    return serialize_contract_detail(result.contract)


@evidence_router.post('/{contract_id}/upload', response=AttachmentSchema, auth=auth)
@transaction.atomic
def upload_evidence(request, contract_id: int, payload: UploadEvidenceRequest):
    user = request.auth
    contract = get_object_or_404(ContractReview, pk=contract_id)

    if not has_permission(user.role, 'upload_evidence'):
        create_exception_log(
            contract, user, 'PERMISSION_EVIDENCE', ErrorCode.PERMISSION_DENIED,
            f'角色[{user.get_role_display()}]无权上传证据'
        )
        return api.create_response(
            request,
            {'detail': f'角色[{user.get_role_display()}]无权上传证据', 'error_code': ErrorCode.PERMISSION_DENIED,
             'contract_no': contract.contract_no},
            status=403
        )

    stage = contract.current_stage
    from .permissions import STAGE_RESPONSIBLE_ROLES, STAGE_EVIDENCE_REQUIREMENTS
    allowed_roles = STAGE_RESPONSIBLE_ROLES.get(stage, set())
    if user.role not in allowed_roles and user.role not in {Role.REVIEW_SUPERVISOR, Role.REVIEW_LEADER, Role.DIRECTOR}:
        create_exception_log(
            contract, user, 'PERMISSION_STAGE', ErrorCode.PERMISSION_DENIED,
            f'当前阶段[{contract.get_current_stage_display()}]不允许[{user.get_role_display()}]上传证据'
        )
        return api.create_response(
            request,
            {'detail': f'当前阶段[{contract.get_current_stage_display()}]不允许您上传证据',
             'error_code': ErrorCode.PERMISSION_DENIED, 'contract_no': contract.contract_no},
            status=403
        )

    stage_config = STAGE_EVIDENCE_REQUIREMENTS.get(stage, {})
    allowed_types = stage_config.get('required_types', set())
    if allowed_types and payload.evidence_type not in allowed_types:
        allowed_labels = [dict(EvidenceType.choices).get(t, t) for t in allowed_types]
        error_msg = f'当前阶段[{contract.get_current_stage_display()}]不支持该证据类型，仅支持：{", ".join(allowed_labels)}'
        create_exception_log(
            contract, user, 'INVALID_EVIDENCE_TYPE', ErrorCode.EVIDENCE_MISSING,
            error_msg, request_data=f'evidence_type={payload.evidence_type}'
        )
        return api.create_response(
            request,
            {'detail': error_msg, 'error_code': ErrorCode.EVIDENCE_MISSING,
             'contract_no': contract.contract_no},
            status=422
        )

    result = validate_version(contract, payload.version)
    if not result:
        create_exception_log(
            contract, user, 'VERSION_CONFLICT', result.error_code,
            result.error_message, request_data=f'version={payload.version}'
        )
        return api.create_response(
            request,
            {'detail': result.error_message, 'error_code': result.error_code,
             'contract_no': contract.contract_no},
            status=422
        )

    att = Attachment.objects.create(
        contract=contract,
        evidence_type=payload.evidence_type,
        file_name=payload.file_name,
        file_path=f'/uploads/{contract.contract_no}/{payload.file_name}',
        file_size=len(payload.file_name),
        uploaded_by=user,
        description=payload.description or '',
        stage=stage
    )

    update_evidence_flags(contract)
    contract.version += 1
    contract.save()

    action_label = '上传证据'
    remarks = f'上传[{att.get_evidence_type_display()}]：{payload.file_name}'
    
    create_record(
        contract, user, action_label,
        remarks=remarks
    )
    
    create_audit_note(
        contract, user, action_label,
        f'[{action_label}] 操作成功。阶段：{contract.get_current_stage_display()}。{remarks}'
    )

    return serialize_attachment(att)


@batch_router.post('/assign', response=BatchProcessResponse, auth=auth)
@transaction.atomic
def batch_assign(request, payload: AssignRequest):
    user = request.auth
    results = []
    success_count = 0
    failed_count = 0

    if not has_permission(user.role, 'assign'):
        return api.create_response(
            request,
            {'detail': f'角色[{user.get_role_display()}]无权批量分派', 'error_code': ErrorCode.PERMISSION_DENIED},
            status=403
        )

    try:
        assignee = User.objects.get(pk=payload.assignee_id)
    except User.DoesNotExist:
        return api.create_response(
            request,
            {'detail': '指派人不存在', 'error_code': '40400'},
            status=404
        )

    for contract_id in payload.contract_ids:
        try:
            contract = ContractReview.objects.select_for_update().get(pk=contract_id)
            
            if str(contract_id) not in payload.versions:
                results.append(BatchResultItem(
                    contract_id=contract_id,
                    contract_no=contract.contract_no,
                    contract_name=contract.contract_name,
                    success=False,
                    error_code=ErrorCode.VERSION_CONFLICT,
                    error_message='缺少版本号，请刷新后重试'
                ))
                failed_count += 1
                continue
                
            expected_version = payload.versions[str(contract_id)]

            process_payload = ProcessRequest(
                action='assign',
                version=expected_version,
                remarks=payload.remarks or ''
            )

            result = execute_contract_action(
                contract, user, 'assign', expected_version,
                payload=process_payload, assignee=assignee, is_batch=True
            )

            if result.success:
                results.append(BatchResultItem(
                    contract_id=contract_id,
                    contract_no=contract.contract_no,
                    contract_name=contract.contract_name,
                    success=True
                ))
                success_count += 1
            else:
                results.append(BatchResultItem(
                    contract_id=contract_id,
                    contract_no=contract.contract_no,
                    contract_name=contract.contract_name,
                    success=False,
                    error_code=result.error_code,
                    error_message=result.error_message
                ))
                failed_count += 1

        except ContractReview.DoesNotExist:
            results.append(BatchResultItem(
                contract_id=contract_id,
                contract_no=f'ID:{contract_id}',
                contract_name='-',
                success=False,
                error_code='40400',
                error_message='合同审查单不存在'
            ))
            failed_count += 1
        except Exception as e:
            results.append(BatchResultItem(
                contract_id=contract_id,
                contract_no=f'ID:{contract_id}',
                contract_name='-',
                success=False,
                error_code='50000',
                error_message=f'系统错误：{str(e)}'
            ))
            failed_count += 1

    return BatchProcessResponse(
        results=results,
        success_count=success_count,
        failed_count=failed_count
    )


@batch_router.post('/process', response=BatchProcessResponse, auth=auth)
@transaction.atomic
def batch_process(request, payload: BatchProcessRequest):
    user = request.auth
    results = []
    success_count = 0
    failed_count = 0

    if not has_permission(user.role, 'batch_process'):
        return api.create_response(
            request,
            {'detail': f'角色[{user.get_role_display()}]无权批量处理', 'error_code': ErrorCode.PERMISSION_DENIED},
            status=403
        )

    for contract_id in payload.contract_ids:
        try:
            contract = ContractReview.objects.select_for_update().get(pk=contract_id)
            
            if str(contract_id) not in payload.versions:
                results.append(BatchResultItem(
                    contract_id=contract_id,
                    contract_no=contract.contract_no,
                    contract_name=contract.contract_name,
                    success=False,
                    error_code=ErrorCode.VERSION_CONFLICT,
                    error_message='缺少版本号，请刷新后重试'
                ))
                failed_count += 1
                continue
                
            expected_version = payload.versions[str(contract_id)]

            process_payload = ProcessRequest(
                action=payload.action,
                version=expected_version,
                target_status=payload.target_status,
                target_stage=payload.target_stage,
                remarks=payload.remarks,
                correction_content=payload.correction_content,
                evidence_complete=payload.evidence_complete
            )

            result = execute_contract_action(
                contract, user, payload.action, expected_version,
                payload=process_payload, is_batch=True
            )

            if result.success:
                results.append(BatchResultItem(
                    contract_id=contract_id,
                    contract_no=contract.contract_no,
                    contract_name=contract.contract_name,
                    success=True
                ))
                success_count += 1
            else:
                results.append(BatchResultItem(
                    contract_id=contract_id,
                    contract_no=contract.contract_no,
                    contract_name=contract.contract_name,
                    success=False,
                    error_code=result.error_code,
                    error_message=result.error_message
                ))
                failed_count += 1

        except ContractReview.DoesNotExist:
            results.append(BatchResultItem(
                contract_id=contract_id,
                contract_no=f'ID:{contract_id}',
                contract_name='-',
                success=False,
                error_code='40400',
                error_message='合同审查单不存在'
            ))
            failed_count += 1
        except Exception as e:
            results.append(BatchResultItem(
                contract_id=contract_id,
                contract_no=f'ID:{contract_id}',
                contract_name='-',
                success=False,
                error_code='50000',
                error_message=f'系统错误：{str(e)}'
            ))
            failed_count += 1

    return BatchProcessResponse(
        results=results,
        success_count=success_count,
        failed_count=failed_count
    )


@statistics_router.get('', response=StatisticsResponse, auth=auth)
def get_statistics(request):
    user = request.auth
    update_all_warning_statuses()

    if not has_permission(user.role, 'view_statistics'):
        return api.create_response(
            request,
            {'detail': f'角色[{user.get_role_display()}]无权查看统计', 'error_code': ErrorCode.PERMISSION_DENIED},
            status=403
        )

    queryset = ContractReview.objects.all()

    visible_statuses = get_role_visible_statuses(user.role)
    if visible_statuses:
        queryset = queryset.filter(status__in=visible_statuses)

    visible_stages = get_role_visible_stages(user.role)
    if visible_stages:
        queryset = queryset.filter(current_stage__in=visible_stages)

    now = timezone.now()
    two_days_later = now + timedelta(days=2)

    from django.db.models import Count

    by_stage = dict(
        queryset.values('current_stage').annotate(count=Count('id')).values_list('current_stage', 'count')
    )
    by_stage = {dict(Stage.choices).get(k, k): v for k, v in by_stage.items()}

    by_handler = dict(
        queryset.filter(current_handler__isnull=False)
        .values('current_handler__username')
        .annotate(count=Count('id'))
        .values_list('current_handler__username', 'count')
    )

    return StatisticsResponse(
        total=queryset.count(),
        pending_assign=queryset.filter(status=Status.PENDING_ASSIGN).count(),
        assigned=queryset.filter(status=Status.ASSIGNED).count(),
        reviewed=queryset.filter(status=Status.REVIEWED).count(),
        normal=queryset.filter(deadline__isnull=True).count() +
               queryset.filter(deadline__gt=two_days_later).count(),
        approaching=queryset.filter(deadline__isnull=False, deadline__gte=now, deadline__lte=two_days_later).count(),
        overdue=queryset.filter(deadline__isnull=False, deadline__lt=now).count(),
        missing_evidence=queryset.filter(has_required_evidence=False).count(),
        by_stage=by_stage,
        by_handler=by_handler
    )


@warning_router.get('', response=WarningQueueResponse, auth=auth)
def get_warning_queue(request):
    user = request.auth
    update_all_warning_statuses()

    queryset = ContractReview.objects.exclude(status=Status.REVIEWED).filter(deadline__isnull=False)

    visible_statuses = get_role_visible_statuses(user.role)
    if visible_statuses:
        queryset = queryset.filter(status__in=visible_statuses)

    now = timezone.now()
    two_days_later = now + timedelta(days=2)

    overdue = queryset.filter(deadline__lt=now).order_by('deadline')
    approaching = queryset.filter(deadline__gte=now, deadline__lte=two_days_later).order_by('deadline')
    normal = queryset.filter(deadline__gt=two_days_later).order_by('deadline')

    def serialize_warning_item(c):
        delta = c.deadline - now
        days_left = delta.days
        warning = c.warning_status
        responsible = c.current_handler.username if c.current_handler else (c.created_by.username if c.created_by else '未指定')
        return WarningQueueItem(
            id=c.id,
            contract_no=c.contract_no,
            contract_name=c.contract_name,
            status_name=c.get_status_display(),
            current_stage_name=c.get_current_stage_display(),
            deadline=c.deadline,
            days_left=days_left,
            warning_status=warning,
            warning_status_name=dict(WarningStatus.choices).get(warning, warning),
            current_handler_name=c.current_handler.username if c.current_handler else None,
            responsible_person=responsible
        )

    stats = {
        'total': queryset.count(),
        'normal': normal.count(),
        'approaching': approaching.count(),
        'overdue': overdue.count(),
    }

    return WarningQueueResponse(
        normal=[serialize_warning_item(c) for c in normal],
        approaching=[serialize_warning_item(c) for c in approaching],
        overdue=[serialize_warning_item(c) for c in overdue],
        statistics=stats
    )


api.add_router('/auth', auth_router)
api.add_router('/contracts', contract_router)
api.add_router('/batch', batch_router)
api.add_router('/statistics', statistics_router)
api.add_router('/warnings', warning_router)
api.add_router('/evidence', evidence_router)


from django.db import models
