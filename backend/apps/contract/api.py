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

    perm_ok, perm_msg = can_process_contract(user, contract, payload.action)
    if not perm_ok:
        create_exception_log(contract, user, 'PERMISSION_PROCESS', ErrorCode.PERMISSION_DENIED, perm_msg)
        return api.create_response(
            request,
            {'detail': perm_msg, 'error_code': ErrorCode.PERMISSION_DENIED, 'contract_no': contract.contract_no},
            status=403
        )

    if payload.target_status:
        trans_ok, trans_msg = can_transition_status(user, contract, payload.target_status)
        if not trans_ok:
            create_exception_log(contract, user, 'STATUS_CONFLICT', ErrorCode.STATUS_CONFLICT, trans_msg)
            return api.create_response(
                request,
                {'detail': trans_msg, 'error_code': ErrorCode.STATUS_CONFLICT, 'contract_no': contract.contract_no},
                status=409
            )

    skip_deadline = (payload.action == 'return')
    val_result = validate_all(
        contract, user, payload.action,
        expected_version=payload.version,
        target_stage=payload.target_stage,
        target_status=payload.target_status,
        skip_deadline=skip_deadline
    )
    if not val_result:
        create_exception_log(
            contract, user, val_result.error_code, val_result.error_code,
            val_result.error_message, request_data=payload.model_dump_json()
        )
        return api.create_response(
            request,
            {'detail': val_result.error_message, 'error_code': val_result.error_code,
             'contract_no': contract.contract_no, 'data': {'missing_evidence': val_result.missing_evidence}},
            status=422
        )

    old_status = contract.status
    old_stage = contract.current_stage

    if payload.target_status:
        contract.status = payload.target_status

    if payload.target_stage:
        contract.current_stage = payload.target_stage

    if payload.evidence_complete is not None:
        from .permissions import STAGE_EVIDENCE_REQUIREMENTS
        stage_config = STAGE_EVIDENCE_REQUIREMENTS.get(contract.current_stage, {})
        field_name = stage_config.get('field')
        if field_name:
            setattr(contract, field_name, payload.evidence_complete)

    if payload.action == 'assign':
        pass
    elif payload.action == 'return':
        if contract.status == Status.ASSIGNED:
            contract.status = Status.PENDING_ASSIGN
            contract.current_stage = Stage.CONTRACT_REVIEW
        elif contract.status == Status.REVIEWED:
            contract.status = Status.ASSIGNED
            contract.current_stage = Stage.OPINION_CORRECTION

    if payload.target_status == Status.REVIEWED:
        contract.current_stage = Stage.FINAL_ARCHIVE

    contract.version += 1
    contract.current_handler = user
    update_evidence_flags(contract)
    update_warning_status(contract)
    contract.save()

    action_labels = {
        'assign': '分派',
        'process': '办理',
        'correct': '补正',
        'review': '审核',
        'return': '退回',
        'archive': '归档',
        'final_review': '最终复核',
        'update_entry': '更新入口数据',
    }
    action_label = action_labels.get(payload.action, payload.action)

    create_record(
        contract, user, action_label,
        from_status=old_status, to_status=contract.status,
        from_stage=old_stage, to_stage=contract.current_stage,
        remarks=payload.remarks or '',
        correction_content=payload.correction_content or ''
    )

    return serialize_contract_detail(contract)


@contract_router.post('/{pk}/assign', response=ContractReviewSchema, auth=auth)
@transaction.atomic
def assign_contract(request, pk: int, payload: ProcessRequest):
    user = request.auth
    contract = get_object_or_404(ContractReview, pk=pk)

    if not has_permission(user.role, 'assign'):
        return api.create_response(
            request,
            {'detail': f'角色[{user.get_role_display()}]无权分派', 'error_code': ErrorCode.PERMISSION_DENIED,
             'contract_no': contract.contract_no},
            status=403
        )

    if contract.status != Status.PENDING_ASSIGN:
        return api.create_response(
            request,
            {'detail': '只有待分派状态的单据可以分派', 'error_code': ErrorCode.STATUS_CONFLICT,
             'contract_no': contract.contract_no},
            status=409
        )

    val_result = validate_all(contract, user, 'assign', expected_version=payload.version,
                              target_status=Status.ASSIGNED)
    if not val_result:
        create_exception_log(
            contract, user, val_result.error_code, val_result.error_code,
            val_result.error_message
        )
        return api.create_response(
            request,
            {'detail': val_result.error_message, 'error_code': val_result.error_code,
             'contract_no': contract.contract_no},
            status=422
        )

    try:
        assignee = User.objects.get(pk=payload.remarks)
    except (User.DoesNotExist, ValueError):
        return api.create_response(
            request,
            {'detail': '指派人不存在', 'error_code': '40400', 'contract_no': contract.contract_no},
            status=404
        )

    old_status = contract.status
    old_stage = contract.current_stage

    contract.status = Status.ASSIGNED
    contract.current_stage = Stage.OPINION_CORRECTION
    contract.assigned_to = assignee
    contract.current_handler = assignee
    contract.version += 1
    update_evidence_flags(contract)
    update_warning_status(contract)
    contract.save()

    create_record(
        contract, user, '分派',
        from_status=old_status, to_status=contract.status,
        from_stage=old_stage, to_stage=contract.current_stage,
        remarks=f'分派给 [{assignee.username}] 处理'
    )

    return serialize_contract_detail(contract)


@evidence_router.post('/{contract_id}/upload', response=AttachmentSchema, auth=auth)
@transaction.atomic
def upload_evidence(request, contract_id: int, payload: UploadEvidenceRequest):
    user = request.auth
    contract = get_object_or_404(ContractReview, pk=contract_id)

    if not has_permission(user.role, 'upload_evidence'):
        return api.create_response(
            request,
            {'detail': f'角色[{user.get_role_display()}]无权上传证据', 'error_code': ErrorCode.PERMISSION_DENIED,
             'contract_no': contract.contract_no},
            status=403
        )

    stage = contract.current_stage
    from .permissions import STAGE_RESPONSIBLE_ROLES
    allowed_roles = STAGE_RESPONSIBLE_ROLES.get(stage, set())
    if user.role not in allowed_roles and user.role not in {Role.REVIEW_SUPERVISOR, Role.REVIEW_LEADER, Role.DIRECTOR}:
        return api.create_response(
            request,
            {'detail': f'当前阶段[{contract.get_current_stage_display()}]不允许您上传证据',
             'error_code': ErrorCode.PERMISSION_DENIED, 'contract_no': contract.contract_no},
            status=403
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

    create_record(
        contract, user, '上传证据',
        remarks=f'上传[{att.get_evidence_type_display()}]：{payload.file_name}'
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
            expected_version = payload.versions.get(str(contract_id), contract.version)

            if contract.status != Status.PENDING_ASSIGN:
                results.append(BatchResultItem(
                    contract_id=contract_id,
                    contract_no=contract.contract_no,
                    success=False,
                    error_code=ErrorCode.STATUS_CONFLICT,
                    error_message=f'状态[{contract.get_status_display()}]不允许分派'
                ))
                failed_count += 1
                continue

            ver_result = validate_version(contract, expected_version)
            if not ver_result:
                results.append(BatchResultItem(
                    contract_id=contract_id,
                    contract_no=contract.contract_no,
                    success=False,
                    error_code=ver_result.error_code,
                    error_message=ver_result.error_message
                ))
                failed_count += 1
                continue

            val_result = validate_all(contract, user, 'assign', expected_version=expected_version,
                                      target_status=Status.ASSIGNED)
            if not val_result:
                results.append(BatchResultItem(
                    contract_id=contract_id,
                    contract_no=contract.contract_no,
                    success=False,
                    error_code=val_result.error_code,
                    error_message=val_result.error_message
                ))
                failed_count += 1
                continue

            old_status = contract.status
            old_stage = contract.current_stage

            contract.status = Status.ASSIGNED
            contract.current_stage = Stage.OPINION_CORRECTION
            contract.assigned_to = assignee
            contract.current_handler = assignee
            contract.version += 1
            update_evidence_flags(contract)
            update_warning_status(contract)
            contract.save()

            create_record(
                contract, user, '批量分派',
                from_status=old_status, to_status=contract.status,
                from_stage=old_stage, to_stage=contract.current_stage,
                remarks=f'批量分派给 [{assignee.username}]。{payload.remarks or ""}'
            )

            results.append(BatchResultItem(
                contract_id=contract_id,
                contract_no=contract.contract_no,
                success=True
            ))
            success_count += 1

        except ContractReview.DoesNotExist:
            results.append(BatchResultItem(
                contract_id=contract_id,
                contract_no=f'ID:{contract_id}',
                success=False,
                error_code='40400',
                error_message='合同审查单不存在'
            ))
            failed_count += 1
        except Exception as e:
            results.append(BatchResultItem(
                contract_id=contract_id,
                contract_no=f'ID:{contract_id}',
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
            expected_version = payload.versions.get(str(contract_id), contract.version)

            perm_ok, perm_msg = can_process_contract(user, contract, payload.action)
            if not perm_ok:
                results.append(BatchResultItem(
                    contract_id=contract_id,
                    contract_no=contract.contract_no,
                    success=False,
                    error_code=ErrorCode.PERMISSION_DENIED,
                    error_message=perm_msg
                ))
                failed_count += 1
                continue

            if payload.target_status:
                trans_ok, trans_msg = can_transition_status(user, contract, payload.target_status)
                if not trans_ok:
                    results.append(BatchResultItem(
                        contract_id=contract_id,
                        contract_no=contract.contract_no,
                        success=False,
                        error_code=ErrorCode.STATUS_CONFLICT,
                        error_message=trans_msg
                    ))
                    failed_count += 1
                    continue

            skip_deadline = (payload.action == 'return')
            val_result = validate_all(
                contract, user, payload.action,
                expected_version=expected_version,
                target_stage=payload.target_stage,
                target_status=payload.target_status,
                skip_deadline=skip_deadline
            )
            if not val_result:
                results.append(BatchResultItem(
                    contract_id=contract_id,
                    contract_no=contract.contract_no,
                    success=False,
                    error_code=val_result.error_code,
                    error_message=val_result.error_message
                ))
                failed_count += 1
                continue

            old_status = contract.status
            old_stage = contract.current_stage

            if payload.target_status:
                contract.status = payload.target_status
            if payload.target_stage:
                contract.current_stage = payload.target_stage

            if payload.action == 'return':
                if contract.status == Status.ASSIGNED:
                    contract.status = Status.PENDING_ASSIGN
                    contract.current_stage = Stage.CONTRACT_REVIEW
                elif contract.status == Status.REVIEWED:
                    contract.status = Status.ASSIGNED
                    contract.current_stage = Stage.OPINION_CORRECTION

            if payload.target_status == Status.REVIEWED:
                contract.current_stage = Stage.FINAL_ARCHIVE

            contract.version += 1
            contract.current_handler = user
            update_evidence_flags(contract)
            update_warning_status(contract)
            contract.save()

            action_labels = {
                'process': '批量办理',
                'correct': '批量补正',
                'review': '批量审核',
                'return': '批量退回',
                'archive': '批量归档',
                'final_review': '批量最终复核',
            }
            action_label = action_labels.get(payload.action, '批量处理')

            create_record(
                contract, user, action_label,
                from_status=old_status, to_status=contract.status,
                from_stage=old_stage, to_stage=contract.current_stage,
                remarks=payload.remarks or '',
                correction_content=payload.correction_content or ''
            )

            results.append(BatchResultItem(
                contract_id=contract_id,
                contract_no=contract.contract_no,
                success=True
            ))
            success_count += 1

        except ContractReview.DoesNotExist:
            results.append(BatchResultItem(
                contract_id=contract_id,
                contract_no=f'ID:{contract_id}',
                success=False,
                error_code='40400',
                error_message='合同审查单不存在'
            ))
            failed_count += 1
        except Exception as e:
            results.append(BatchResultItem(
                contract_id=contract_id,
                contract_no=f'ID:{contract_id}',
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
