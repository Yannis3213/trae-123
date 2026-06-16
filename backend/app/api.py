from datetime import datetime, timedelta
from typing import List, Optional
from django.db import models
from django.http import HttpRequest
from django.contrib.auth import authenticate, login, logout
from django.utils import timezone
from ninja import NinjaAPI, Query
from ninja.security import HttpBearer

from registration.models import (
    User, UserRole, HouseholdRegistrationForm, FormStatus,
    WarningLevel, Evidence, OperationRecord, MonthlyQueue, BusinessType
)
from .schemas import (
    LoginSchema, LoginResponse, UserOut,
    HouseholdRegistrationFormOut, HouseholdRegistrationFormCreate,
    HouseholdRegistrationFormUpdate, StatusUpdateSchema,
    EvidenceOut, EvidenceCreate, EvidenceUpdate,
    OperationRecordOut, MonthlyQueueOut, FormListResponse, ApiResponse,
    AllowedTransitionOut, SuggestedOwnerOut,
)


api = NinjaAPI(
    title='派出所-月底集中处理户籍办理单系统 API',
    version='1.0.0',
    description='户籍办理单责任链系统接口文档',
    csrf=False,
)


class AuthBearer(HttpBearer):
    def authenticate(self, request, token):
        try:
            user = User.objects.get(username=token)
            request.user = user
            return user
        except User.DoesNotExist:
            return None


auth = AuthBearer()


STATUS_FLOW_MAP = {
    (FormStatus.PENDING_ASSIGNMENT, FormStatus.PROCESSING): [UserRole.DISPATCHER, UserRole.REGISTRAR],
    (FormStatus.PROCESSING, FormStatus.PENDING_REVIEW): [UserRole.OFFICER, UserRole.REVIEWER],
    (FormStatus.PROCESSING, FormStatus.RETURNED_FOR_CORRECTION): [UserRole.OFFICER, UserRole.REVIEWER],
    (FormStatus.PROCESSING, FormStatus.MISSING_MATERIALS): [UserRole.OFFICER, UserRole.REVIEWER],
    (FormStatus.PROCESSING, FormStatus.TIMEOUT): [UserRole.OFFICER, UserRole.REVIEWER],
    (FormStatus.PROCESSING, FormStatus.STATUS_CONFLICT): [UserRole.OFFICER, UserRole.REVIEWER],
    (FormStatus.MISSING_MATERIALS, FormStatus.PROCESSING): [UserRole.REGISTRAR, UserRole.DISPATCHER],
    (FormStatus.TIMEOUT, FormStatus.PROCESSING): [UserRole.REGISTRAR, UserRole.DISPATCHER],
    (FormStatus.RETURNED_FOR_CORRECTION, FormStatus.PROCESSING): [UserRole.REGISTRAR, UserRole.DISPATCHER],
    (FormStatus.PENDING_REVIEW, FormStatus.CLOSED): [UserRole.SUPERVISOR],
    (FormStatus.PENDING_REVIEW, FormStatus.RETURNED_FOR_CORRECTION): [UserRole.SUPERVISOR],
    (FormStatus.PENDING_REVIEW, FormStatus.MISSING_MATERIALS): [UserRole.SUPERVISOR],
    (FormStatus.PENDING_REVIEW, FormStatus.TIMEOUT): [UserRole.SUPERVISOR],
    (FormStatus.PENDING_REVIEW, FormStatus.STATUS_CONFLICT): [UserRole.SUPERVISOR],
    (FormStatus.STATUS_CONFLICT, FormStatus.PROCESSING): [UserRole.SUPERVISOR],
    (FormStatus.STATUS_CONFLICT, FormStatus.CLOSED): [UserRole.SUPERVISOR],
}

EXCEPTION_STATUS_SET = {
    FormStatus.RETURNED_FOR_CORRECTION,
    FormStatus.MISSING_MATERIALS,
    FormStatus.TIMEOUT,
    FormStatus.STATUS_CONFLICT,
}

EXCEPTION_HINTS = {
    FormStatus.RETURNED_FOR_CORRECTION: '请详细说明需要补正的具体材料、核验点或信息更正项，便于登记员逐项对照修正',
    FormStatus.MISSING_MATERIALS: '请列出缺失的材料清单（如房产证明原件、结婚证核验件等）及补件期限',
    FormStatus.TIMEOUT: '请说明超时原因（补充材料等待/申请人联系不畅/核验流程复杂等）及预计完成时间',
    FormStatus.STATUS_CONFLICT: '请描述冲突来源（数据重复/多方审核意见不一致/系统异常等）及需负责人介入确认的具体事项',
}

SUGGESTED_OWNER_ROLES = {
    FormStatus.PROCESSING: [UserRole.REVIEWER, UserRole.OFFICER],
    FormStatus.PENDING_REVIEW: [UserRole.SUPERVISOR],
    FormStatus.RETURNED_FOR_CORRECTION: [UserRole.REGISTRAR, UserRole.DISPATCHER],
    FormStatus.MISSING_MATERIALS: [UserRole.REGISTRAR, UserRole.DISPATCHER],
    FormStatus.TIMEOUT: [UserRole.REVIEWER, UserRole.OFFICER],
    FormStatus.STATUS_CONFLICT: [UserRole.SUPERVISOR],
    FormStatus.CLOSED: [],
}


def serialize_user(user):
    if not user:
        return None
    return {
        'id': user.id,
        'username': user.username,
        'role': user.role,
        'role_display': user.get_role_display(),
        'employee_id': user.employee_id,
        'phone': user.phone,
        'first_name': user.first_name,
        'last_name': user.last_name,
        'token': user.username,
    }


def serialize_evidence(evidence):
    return {
        'id': evidence.id,
        'form_id': evidence.form_id,
        'evidence_type': evidence.evidence_type,
        'evidence_type_display': evidence.get_evidence_type_display(),
        'evidence_name': evidence.evidence_name,
        'description': evidence.description,
        'is_valid': evidence.is_valid,
        'uploaded_by': serialize_user(evidence.uploaded_by),
        'uploaded_at': evidence.uploaded_at,
    }


def serialize_operation_record(record):
    old_status = record.old_status if record.old_status and record.old_status != '' else None
    new_status = record.new_status if record.new_status and record.new_status != '' else None
    return {
        'id': record.id,
        'form_id': record.form_id,
        'operator': serialize_user(record.operator),
        'operator_role': record.operator_role,
        'operator_role_display': record.get_operator_role_display(),
        'action': record.action,
        'old_status': old_status,
        'old_status_display': record.get_old_status_display() if old_status else None,
        'new_status': new_status,
        'new_status_display': record.get_new_status_display() if new_status else None,
        'notes': record.notes,
        'created_at': record.created_at,
    }


def serialize_monthly_queue(entry):
    return {
        'id': entry.id,
        'form_id': entry.form_id,
        'form_no': entry.form.form_no,
        'applicant_name': entry.form.applicant_name,
        'business_type': entry.form.business_type,
        'business_type_display': entry.form.get_business_type_display(),
        'responsible_person': serialize_user(entry.responsible_person),
        'queue_month': entry.queue_month,
        'deadline': entry.deadline,
        'warning_level': entry.warning_level,
        'warning_level_display': entry.get_warning_level_display(),
        'form_status': entry.form_status,
        'form_status_display': entry.get_form_status_display(),
        'exception_reason': entry.form.exception_reason,
        'position': entry.position,
        'added_at': entry.added_at,
    }


def serialize_form(form, current_user=None):
    evidences = Evidence.objects.filter(form=form)
    operation_records = OperationRecord.objects.filter(form=form).order_by('-created_at')
    queue_entry = MonthlyQueue.objects.filter(form=form).first()

    result = {
        'id': form.id,
        'form_no': form.form_no,
        'applicant_name': form.applicant_name,
        'applicant_id_card': form.applicant_id_card,
        'applicant_phone': form.applicant_phone,
        'applicant_address': form.applicant_address,
        'business_type': form.business_type,
        'business_type_display': form.get_business_type_display(),
        'description': form.description,
        'status': form.status,
        'status_display': form.get_status_display(),
        'current_owner': serialize_user(form.current_owner),
        'registrar': serialize_user(form.registrar),
        'reviewer': serialize_user(form.reviewer),
        'supervisor': serialize_user(form.supervisor),
        'exception_reason': form.exception_reason,
        'correction_notes': form.correction_notes,
        'warning_level': form.warning_level,
        'warning_level_display': form.get_warning_level_display(),
        'deadline': form.deadline,
        'created_at': form.created_at,
        'updated_at': form.updated_at,
        'closed_at': form.closed_at,
        'evidences': [serialize_evidence(e) for e in evidences],
        'operation_records': [serialize_operation_record(r) for r in operation_records],
        'queue_entry': serialize_monthly_queue(queue_entry) if queue_entry else None,
        'allowed_transitions': compute_allowed_transitions(form, current_user),
    }
    return result


def check_permission(user, allowed_roles):
    if not user or not user.is_authenticated:
        return False, '用户未登录'
    if user.role not in allowed_roles:
        return False, f'{user.get_role_display()}无此操作权限'
    return True, ''


def get_display_label(enum_value, choices):
    for v, label in choices:
        if v == enum_value:
            return label
    return str(enum_value)


def compute_allowed_transitions(form, current_user):
    if not current_user or not current_user.role:
        return []
    current_status = form.status
    user_role = current_user.role
    transitions = []
    for (from_status, to_status), roles in STATUS_FLOW_MAP.items():
        if from_status != current_status:
            continue
        if user_role not in roles:
            continue
        suggested_owner = None
        suggested_roles = SUGGESTED_OWNER_ROLES.get(to_status, [])
        if suggested_roles:
            first_role = suggested_roles[0]
            suggested_user = (
                form.reviewer if first_role == UserRole.REVIEWER and form.reviewer
                else form.registrar if first_role == UserRole.REGISTRAR and form.registrar
                else form.supervisor if first_role == UserRole.SUPERVISOR and form.supervisor
                else User.objects.filter(role=first_role).first()
            )
            if suggested_user:
                suggested_owner = {
                    'role': suggested_user.role,
                    'role_display': suggested_user.get_role_display(),
                    'username': suggested_user.username,
                    'first_name': suggested_user.first_name,
                    'last_name': suggested_user.last_name,
                }
            else:
                role_display = get_display_label(first_role, UserRole.choices)
                suggested_owner = {
                    'role': first_role,
                    'role_display': role_display,
                }
        target_label = get_display_label(to_status, FormStatus.choices)
        transitions.append({
            'target_status': to_status,
            'target_status_display': target_label,
            'requires_exception_reason': to_status in EXCEPTION_STATUS_SET,
            'exception_hint': EXCEPTION_HINTS.get(to_status, ''),
            'suggested_owner': suggested_owner,
        })
    return transitions


def generate_form_no():
    today = timezone.now()
    prefix = f'HJ{today.strftime("%Y%m")}'
    last_form = HouseholdRegistrationForm.objects.filter(
        form_no__startswith=prefix
    ).order_by('-form_no').first()
    if last_form:
        seq = int(last_form.form_no[-4:]) + 1
    else:
        seq = 1
    return f'{prefix}{seq:04d}'


def add_to_monthly_queue(form, operator):
    now = timezone.now()
    queue_month = now.strftime('%Y-%m')
    deadline = now + timedelta(days=15)

    position = MonthlyQueue.objects.filter(queue_month=queue_month).count()

    existing_position = None
    try:
        existing_entry = MonthlyQueue.objects.get(form=form)
        existing_position = existing_entry.position
    except MonthlyQueue.DoesNotExist:
        pass

    queue_entry, created = MonthlyQueue.objects.update_or_create(
        form=form,
        defaults={
            'responsible_person': operator,
            'queue_month': queue_month,
            'deadline': deadline,
            'warning_level': form.warning_level,
            'form_status': form.status,
            'position': existing_position if existing_position is not None else position,
        }
    )
    return queue_entry


def update_queue_status(form, responsible_person=None):
    try:
        queue_entry = MonthlyQueue.objects.get(form=form)
        queue_entry.form_status = form.status
        queue_entry.warning_level = form.warning_level
        if responsible_person:
            queue_entry.responsible_person = responsible_person
        queue_entry.save()
    except MonthlyQueue.DoesNotExist:
        pass


@api.get('/health', summary='健康检查')
def health_check(request):
    return {'status': 'ok', 'time': timezone.now().isoformat()}


@api.post('/auth/login', response=LoginResponse, summary='用户登录')
def user_login(request, payload: LoginSchema):
    user = authenticate(username=payload.username, password=payload.password)
    if user:
        login(request, user)
        return {
            'success': True,
            'message': f'{user.get_role_display()}登录成功',
            'user': serialize_user(user),
        }
    return {
        'success': False,
        'message': '用户名或密码错误',
        'user': None,
    }


@api.post('/auth/logout', summary='用户登出')
def user_logout(request):
    logout(request)
    return {'success': True, 'message': '登出成功'}


@api.get('/auth/me', response=UserOut, auth=auth, summary='获取当前用户信息')
def get_current_user(request):
    return serialize_user(request.auth)


@api.get('/forms', response=FormListResponse, auth=auth, summary='获取办理单列表')
def get_forms(
    request,
    status: Optional[FormStatus] = Query(None, description='状态筛选'),
    business_type: Optional[BusinessType] = Query(None, description='业务类型'),
    warning_level: Optional[WarningLevel] = Query(None, description='预警等级'),
    keyword: Optional[str] = Query(None, description='关键词搜索'),
    page: int = Query(1, description='页码'),
    page_size: int = Query(20, description='每页条数'),
):
    queryset = HouseholdRegistrationForm.objects.all()

    if status:
        queryset = queryset.filter(status=status)
    if business_type:
        queryset = queryset.filter(business_type=business_type)
    if warning_level:
        queryset = queryset.filter(warning_level=warning_level)
    if keyword:
        queryset = queryset.filter(
            models.Q(form_no__icontains=keyword) |
            models.Q(applicant_name__icontains=keyword) |
            models.Q(applicant_id_card__icontains=keyword)
        )

    total = queryset.count()
    start = (page - 1) * page_size
    end = start + page_size
    items = queryset.order_by('-created_at')[start:end]

    return {
        'total': total,
        'items': [serialize_form(f) for f in items],
    }


@api.get('/forms/{form_id}', response=HouseholdRegistrationFormOut, auth=auth, summary='获取办理单详情')
def get_form(request, form_id: int):
    form = HouseholdRegistrationForm.objects.get(id=form_id)
    return serialize_form(form, current_user=request.auth)


@api.post('/forms', response=HouseholdRegistrationFormOut, auth=auth, summary='创建办理单')
def create_form(request, payload: HouseholdRegistrationFormCreate):
    user = request.auth
    allowed, msg = check_permission(user, [UserRole.DISPATCHER, UserRole.REGISTRAR])
    if not allowed:
        return api.create_response(request, {'success': False, 'message': msg}, status=403)

    form = HouseholdRegistrationForm.objects.create(
        form_no=generate_form_no(),
        applicant_name=payload.applicant_name,
        applicant_id_card=payload.applicant_id_card,
        applicant_phone=payload.applicant_phone,
        applicant_address=payload.applicant_address,
        business_type=payload.business_type,
        description=payload.description,
        status=FormStatus.PENDING_ASSIGNMENT,
        registrar=user if user.role == UserRole.REGISTRAR else None,
        current_owner=user if user.role == UserRole.REGISTRAR else None,
    )

    OperationRecord.objects.create(
        form=form,
        operator=user,
        action='创建办理单',
        old_status=None,
        new_status=FormStatus.PENDING_ASSIGNMENT,
        notes='接警员创建办理单'
    )

    if user.role == UserRole.REGISTRAR:
        form.update_status(FormStatus.PROCESSING, user, notes='登记员接收办理单，开始处理')
        add_to_monthly_queue(form, user)
        update_queue_status(form)

    return serialize_form(form, current_user=user)


@api.put('/forms/{form_id}', response=HouseholdRegistrationFormOut, auth=auth, summary='更新办理单基本信息')
def update_form(request, form_id: int, payload: HouseholdRegistrationFormUpdate):
    user = request.auth
    form = HouseholdRegistrationForm.objects.get(id=form_id)

    allowed_roles = []
    if form.status in [FormStatus.PENDING_ASSIGNMENT, FormStatus.RETURNED_FOR_CORRECTION]:
        allowed_roles = [UserRole.DISPATCHER, UserRole.REGISTRAR]
    elif form.status == FormStatus.PROCESSING:
        allowed_roles = [UserRole.OFFICER, UserRole.REVIEWER, UserRole.REGISTRAR]
    elif form.status == FormStatus.PENDING_REVIEW:
        allowed_roles = [UserRole.SUPERVISOR]

    allowed, msg = check_permission(user, allowed_roles)
    if not allowed:
        return api.create_response(request, {'success': False, 'message': msg}, status=403)

    for field, value in payload.dict(exclude_unset=True).items():
        if value is not None:
            setattr(form, field, value)
    form.save()

    OperationRecord.objects.create(
        form=form,
        operator=user,
        action='更新办理单信息',
        notes=f'更新字段: {", ".join(payload.dict(exclude_unset=True).keys())}'
    )

    return serialize_form(form, current_user=user)


@api.post('/forms/{form_id}/status', response=HouseholdRegistrationFormOut, auth=auth, summary='变更办理单状态')
def update_form_status(request, form_id: int, payload: StatusUpdateSchema):
    user = request.auth
    form = HouseholdRegistrationForm.objects.get(id=form_id)

    allowed_roles = STATUS_FLOW_MAP.get((form.status, payload.new_status))
    if not allowed_roles:
        return api.create_response(
            request,
            {'success': False, 'message': f'不允许从{form.get_status_display()}直接变更为{payload.new_status.label}'},
            status=400
        )

    allowed, msg = check_permission(user, allowed_roles)
    if not allowed:
        return api.create_response(request, {'success': False, 'message': msg}, status=403)

    notes = payload.notes
    queue_responsible = None

    if payload.new_status == FormStatus.PROCESSING:
        if form.status == FormStatus.STATUS_CONFLICT:
            suggested = (form.reviewer or User.objects.filter(role=UserRole.REVIEWER).first()
                         or User.objects.filter(role=UserRole.OFFICER).first())
            form.current_owner = suggested
            queue_responsible = suggested
            form.warning_level = WarningLevel.WARNING
            notes = (notes or '') + '（状态冲突解除，责任人交回审核主管继续核验）'
            if payload.exception_reason:
                form.exception_reason = payload.exception_reason
            else:
                form.exception_reason = form.exception_reason
        elif user.role in [UserRole.OFFICER, UserRole.REVIEWER]:
            form.reviewer = user if user.role == UserRole.REVIEWER else form.reviewer
            form.current_owner = user
            queue_responsible = user
            notes = notes or '民警开始处理办理单'
            form.exception_reason = ''
        elif user.role in [UserRole.REGISTRAR, UserRole.DISPATCHER]:
            if form.status == FormStatus.RETURNED_FOR_CORRECTION:
                notes = notes or '登记员完成补正，重新提交处理'
                form.correction_notes = payload.notes or form.correction_notes
                form.exception_reason = ''
            elif form.status == FormStatus.MISSING_MATERIALS:
                notes = notes or '材料补全，继续处理'
                form.exception_reason = ''
            elif form.status == FormStatus.PENDING_ASSIGNMENT:
                form.registrar = user
                notes = notes or '登记员接收办理单'
            elif form.status == FormStatus.TIMEOUT:
                notes = notes or '超时办理单恢复处理'
                form.exception_reason = ''
            form.current_owner = user
            queue_responsible = user
            if not form.registrar:
                form.registrar = user

    elif payload.new_status == FormStatus.PENDING_REVIEW:
        form.reviewer = user
        if not form.supervisor:
            default_supervisor = User.objects.filter(role=UserRole.SUPERVISOR).first()
            if default_supervisor:
                form.supervisor = default_supervisor
        form.current_owner = form.supervisor
        queue_responsible = form.supervisor
        notes = notes or '民警审核通过，提交负责人复核'

    elif payload.new_status == FormStatus.RETURNED_FOR_CORRECTION:
        if user.role in [UserRole.OFFICER, UserRole.REVIEWER]:
            notes = notes or '审核不通过，退回补正'
        elif user.role == UserRole.SUPERVISOR:
            notes = notes or '复核不通过，退回登记员补正'
        form.current_owner = form.registrar
        queue_responsible = form.registrar
        if payload.exception_reason:
            form.exception_reason = payload.exception_reason
        form.correction_notes = payload.notes or form.correction_notes

    elif payload.new_status == FormStatus.MISSING_MATERIALS:
        if form.status == FormStatus.PENDING_REVIEW:
            notes = notes or '复核发现材料缺失，退回补充'
        else:
            notes = notes or '材料缺失，等待补充'
        form.current_owner = form.registrar
        queue_responsible = form.registrar
        if payload.exception_reason:
            form.exception_reason = payload.exception_reason

    elif payload.new_status == FormStatus.TIMEOUT:
        if form.status == FormStatus.PENDING_REVIEW:
            notes = notes or '复核阶段办理超时'
        else:
            notes = notes or '办理超时'
        form.warning_level = WarningLevel.CRITICAL
        queue_responsible = form.current_owner
        if payload.exception_reason:
            form.exception_reason = payload.exception_reason

    elif payload.new_status == FormStatus.STATUS_CONFLICT:
        if form.status == FormStatus.PENDING_REVIEW:
            notes = notes or '复核阶段检测到状态冲突，需负责人介入确认'
        else:
            notes = notes or '系统检测到状态冲突，需负责人介入'
        if not form.supervisor:
            default_supervisor = User.objects.filter(role=UserRole.SUPERVISOR).first()
            if default_supervisor:
                form.supervisor = default_supervisor
        form.current_owner = form.supervisor
        form.warning_level = WarningLevel.CRITICAL
        queue_responsible = form.supervisor
        if payload.exception_reason:
            form.exception_reason = payload.exception_reason

    elif payload.new_status == FormStatus.CLOSED:
        form.supervisor = user
        form.current_owner = None
        queue_responsible = user
        if form.status == FormStatus.STATUS_CONFLICT:
            notes = notes or '负责人确认状态冲突已解决，办结归档'
        else:
            notes = notes or '复核通过，办结归档'
        form.exception_reason = ''

    if payload.warning_level:
        form.warning_level = payload.warning_level

    if payload.exception_reason and not form.exception_reason:
        form.exception_reason = payload.exception_reason

    form.update_status(
        payload.new_status,
        user,
        notes=notes,
        exception_reason=payload.exception_reason
    )

    try:
        existing_queue = MonthlyQueue.objects.get(form=form)
        update_queue_status(form, queue_responsible)
    except MonthlyQueue.DoesNotExist:
        if payload.new_status in [FormStatus.PROCESSING, FormStatus.PENDING_REVIEW, FormStatus.MISSING_MATERIALS,
                                   FormStatus.TIMEOUT, FormStatus.RETURNED_FOR_CORRECTION,
                                   FormStatus.STATUS_CONFLICT, FormStatus.CLOSED]:
            add_to_monthly_queue(form, queue_responsible or user)

    return serialize_form(form, current_user=user)


@api.get('/forms/{form_id}/evidences', response=List[EvidenceOut], auth=auth, summary='获取办理单证据列表')
def get_form_evidences(request, form_id: int):
    evidences = Evidence.objects.filter(form_id=form_id)
    return [serialize_evidence(e) for e in evidences]


@api.post('/forms/{form_id}/evidences', response=EvidenceOut, auth=auth, summary='添加证据材料')
def add_evidence(request, form_id: int, payload: EvidenceCreate):
    user = request.auth
    form = HouseholdRegistrationForm.objects.get(id=form_id)

    allowed_roles = []
    if form.status in [FormStatus.PENDING_ASSIGNMENT, FormStatus.RETURNED_FOR_CORRECTION, FormStatus.MISSING_MATERIALS]:
        allowed_roles = [UserRole.DISPATCHER, UserRole.REGISTRAR]
    elif form.status == FormStatus.PROCESSING:
        allowed_roles = [UserRole.OFFICER, UserRole.REVIEWER, UserRole.REGISTRAR]
    elif form.status == FormStatus.PENDING_REVIEW:
        allowed_roles = [UserRole.SUPERVISOR, UserRole.REVIEWER]

    allowed, msg = check_permission(user, allowed_roles)
    if not allowed:
        return api.create_response(request, {'success': False, 'message': msg}, status=403)

    evidence = Evidence.objects.create(
        form=form,
        evidence_type=payload.evidence_type,
        evidence_name=payload.evidence_name,
        description=payload.description,
        is_valid=payload.is_valid,
        uploaded_by=user,
    )

    OperationRecord.objects.create(
        form=form,
        operator=user,
        action='添加证据材料',
        notes=f'添加{evidence.get_evidence_type_display()}: {evidence.evidence_name}'
    )

    if form.status == FormStatus.MISSING_MATERIALS:
        form.update_status(FormStatus.PROCESSING, user, notes='材料补充完成')
        update_queue_status(form)

    return serialize_evidence(evidence)


@api.put('/evidences/{evidence_id}', response=EvidenceOut, auth=auth, summary='更新证据材料')
def update_evidence(request, evidence_id: int, payload: EvidenceUpdate):
    user = request.auth
    evidence = Evidence.objects.get(id=evidence_id)
    form = evidence.form

    allowed_roles = [UserRole.REGISTRAR, UserRole.OFFICER, UserRole.REVIEWER, UserRole.SUPERVISOR]
    allowed, msg = check_permission(user, allowed_roles)
    if not allowed:
        return api.create_response(request, {'success': False, 'message': msg}, status=403)

    for field, value in payload.dict(exclude_unset=True).items():
        if value is not None:
            setattr(evidence, field, value)
    evidence.save()

    OperationRecord.objects.create(
        form=form,
        operator=user,
        action='更新证据材料',
        notes=f'更新{evidence.get_evidence_type_display()}: {evidence.evidence_name}'
    )

    return serialize_evidence(evidence)


@api.get('/forms/{form_id}/records', response=List[OperationRecordOut], auth=auth, summary='获取操作记录')
def get_form_records(request, form_id: int):
    records = OperationRecord.objects.filter(form_id=form_id).order_by('-created_at')
    return [serialize_operation_record(r) for r in records]


@api.get('/queue/monthly', response=List[MonthlyQueueOut], auth=auth, summary='获取月底队列')
def get_monthly_queue(
    request,
    queue_month: Optional[str] = Query(None, description='队列月份 YYYY-MM'),
    warning_level: Optional[WarningLevel] = Query(None, description='预警等级'),
    form_status: Optional[FormStatus] = Query(None, description='办理单状态'),
):
    if not queue_month:
        queue_month = timezone.now().strftime('%Y-%m')

    queryset = MonthlyQueue.objects.filter(queue_month=queue_month)
    if warning_level:
        queryset = queryset.filter(warning_level=warning_level)
    if form_status:
        queryset = queryset.filter(form_status=form_status)

    return [serialize_monthly_queue(e) for e in queryset.order_by('position', 'warning_level')]


@api.get('/constants', summary='获取常量枚举')
def get_constants(request):
    return {
        'user_roles': [{'value': r.value, 'label': r.label} for r in UserRole],
        'form_statuses': [{'value': r.value, 'label': r.label} for r in FormStatus],
        'warning_levels': [{'value': r.value, 'label': r.label} for r in WarningLevel],
        'business_types': [{'value': r.value, 'label': r.label} for r in BusinessType],
        'evidence_types': [
            {'value': 'id_card', 'label': '身份证'},
            {'value': 'household_book', 'label': '户口簿'},
            {'value': 'birth_cert', 'label': '出生证明'},
            {'value': 'marriage_cert', 'label': '结婚证'},
            {'value': 'property_proof', 'label': '房产证明'},
            {'value': 'other', 'label': '其他材料'},
        ],
    }

