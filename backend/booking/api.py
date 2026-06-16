import os
import uuid
from datetime import datetime, date
from typing import List, Optional
from pathlib import Path

from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.db import transaction
from django.db.models import Q, Count
from django.http import FileResponse
from django.utils import timezone
from ninja import NinjaAPI, File, Form, UploadedFile
from ninja.errors import HttpError
from ninja.security import SessionAuth

from .models import (
    UserProfile, Role, BookingStatus, BookingApplication, LoadingConfirmation,
    BookingRegistration, Attachment, OperationRecord, BatchImport,
    BatchImportItem, BatchRetryRecord, ImportResultType, FailureReason
)
from .schemas import (
    LoginIn, LoginOut, UserOut, BookingApplicationOut, BookingApplicationIn,
    BookingListResponse, BookingDetailOut, LoadingConfirmationOut, LoadingConfirmationIn,
    BookingRegistrationOut, BookingRegistrationIn, AttachmentOut,
    OperationRecordOut, CorrectionIn, ReviewIn, HandleIn,
    LoadingConfirmIn, RegistrationIn,
    BatchImportOut, BatchImportItemOut, BatchImportResult, BatchRetryIn, StatisticsOut
)


class DjangoSessionAuth(SessionAuth):
    def authenticate(self, request, key=None):
        user_id = request.session.get('user_id')
        if user_id:
            try:
                user = User.objects.get(id=user_id)
                if user.is_active:
                    request.user = user
                    return user
            except User.DoesNotExist:
                pass
        return None


api = NinjaAPI(title='外贸公司订舱申请系统 API', version='1.0.0', auth=DjangoSessionAuth(csrf=False))


MEDIA_ROOT = Path(__file__).resolve().parent.parent / 'media'
ATTACHMENT_DIR = MEDIA_ROOT / 'attachments'
IMPORT_DIR = MEDIA_ROOT / 'imports'


def _ensure_dirs():
    ATTACHMENT_DIR.mkdir(parents=True, exist_ok=True)
    IMPORT_DIR.mkdir(parents=True, exist_ok=True)


_ensure_dirs()


def _get_user_profile(user: User) -> UserProfile:
    profile, _ = UserProfile.objects.get_or_create(user=user, defaults={'role': Role.SALES})
    return profile


def _user_to_out(user: User) -> UserOut:
    if not user:
        return None
    profile = _get_user_profile(user)
    return UserOut(
        id=user.id,
        username=user.username,
        first_name=user.first_name,
        last_name=user.last_name,
        role=profile.role,
        role_display=profile.get_role_display(),
    )


def _get_role_display(role: str) -> str:
    if not role:
        return ''
    try:
        return Role(role).label
    except ValueError:
        return role


def _get_status_display(status: str) -> str:
    if not status:
        return ''
    try:
        return BookingStatus(status).label
    except ValueError:
        return status


def _get_result_type_display(rt: str) -> str:
    if not rt:
        return ''
    try:
        return ImportResultType(rt).label
    except ValueError:
        return rt


def _get_failure_reason_display(fr: str) -> str:
    if not fr:
        return ''
    try:
        return FailureReason(fr).label
    except ValueError:
        return fr


def _add_op_record(booking, action, action_display, operator, from_status='', to_status='',
                   opinion='', remark='', evidence='', exception_reason=''):
    profile = _get_user_profile(operator)
    OperationRecord.objects.create(
        booking=booking,
        action=action,
        action_display=action_display,
        operator=operator,
        operator_role=profile.role,
        from_status=from_status,
        to_status=to_status,
        opinion=opinion,
        remark=remark,
        evidence=evidence,
        exception_reason=exception_reason,
    )


ACTION_RULES = {
    'correct': {
        'roles': [Role.SALES, Role.MANAGER],
        'from_statuses': [BookingStatus.NEEDS_CORRECTION, BookingStatus.REJECTED],
        'to_status': BookingStatus.PENDING_REVIEW,
        'display': '补正订舱申请',
    },
    'review_pass': {
        'roles': [Role.DOC_SUPERVISOR, Role.MANAGER],
        'from_statuses': [BookingStatus.PENDING_REVIEW, BookingStatus.NEEDS_CORRECTION],
        'to_status': BookingStatus.REVIEW_PASSED,
        'display': '审核通过',
    },
    'review_reject': {
        'roles': [Role.DOC_SUPERVISOR, Role.MANAGER],
        'from_statuses': [BookingStatus.PENDING_REVIEW, BookingStatus.NEEDS_CORRECTION],
        'to_status': BookingStatus.NEEDS_CORRECTION,
        'display': '审核驳回（待补正）',
    },
    'sync': {
        'roles': [Role.MANAGER],
        'from_statuses': [BookingStatus.REVIEW_PASSED],
        'to_status': BookingStatus.SYNCED,
        'display': '同步完成',
    },
    'reject': {
        'roles': [Role.MANAGER],
        'from_statuses': [BookingStatus.REVIEW_PASSED],
        'to_status': BookingStatus.REJECTED,
        'display': '驳回收口',
    },
    'confirm_loading': {
        'roles': [Role.DOC_SUPERVISOR, Role.MANAGER],
        'from_statuses': [BookingStatus.PENDING_REVIEW, BookingStatus.NEEDS_CORRECTION, BookingStatus.REVIEW_PASSED],
        'to_status': None,
        'display': '确认装柜',
    },
    'register_booking': {
        'roles': [Role.DOC_SUPERVISOR, Role.MANAGER],
        'from_statuses': [BookingStatus.PENDING_REVIEW, BookingStatus.NEEDS_CORRECTION, BookingStatus.REVIEW_PASSED],
        'to_status': None,
        'display': '完成订舱登记',
    },
}


def _get_allowed_actions(booking, user):
    profile = _get_user_profile(user)
    role = profile.role
    status = booking.status
    actions = []

    is_editable = status in [
        BookingStatus.PENDING_REVIEW,
        BookingStatus.NEEDS_CORRECTION,
        BookingStatus.REVIEW_PASSED,
    ]

    if is_editable:
        actions.extend(['update_booking', 'update_loading', 'update_registration'])

    for action_name, rule in ACTION_RULES.items():
        if role in rule['roles'] and status in rule['from_statuses']:
            if action_name == 'review_pass' or action_name == 'review_reject':
                if 'review' not in actions:
                    actions.append('review')
            elif action_name == 'confirm_loading':
                if 'confirm_loading' not in actions:
                    actions.append('confirm_loading')
            elif action_name == 'register_booking':
                if 'register_booking' not in actions:
                    actions.append('register_booking')
            elif action_name == 'correct':
                if 'correction' not in actions:
                    actions.append('correction')
            else:
                if action_name not in actions:
                    actions.append(action_name)

    actions.append('upload_attachment')
    actions.append('view_records')

    return actions


def _booking_to_out(booking, user=None):
    data = {
        'id': booking.id,
        'booking_no': booking.booking_no,
        'customer_name': booking.customer_name,
        'shipper': booking.shipper,
        'consignee': booking.consignee,
        'notify_party': booking.notify_party,
        'pol': booking.pol,
        'pod': booking.pod,
        'final_dest': booking.final_dest,
        'vessel': booking.vessel,
        'voyage': booking.voyage,
        'etd': booking.etd,
        'eta': booking.eta,
        'container_type': booking.container_type,
        'container_qty': booking.container_qty,
        'cargo_desc': booking.cargo_desc,
        'weight': booking.weight,
        'volume': booking.volume,
        'status': booking.status,
        'status_display': _get_status_display(booking.status),
        'version': booking.version,
        'sales_person': booking.sales_person.username if booking.sales_person else None,
        'handler': booking.handler.username if booking.handler else None,
        'last_handler': booking.last_handler.username if booking.last_handler else None,
        'last_opinion': booking.last_opinion,
        'audit_remark': booking.audit_remark,
        'created_at': booking.created_at,
        'updated_at': booking.updated_at,
        'synced_at': booking.synced_at,
        'allowed_actions': [],
    }
    if hasattr(booking, 'loading_confirmation') and booking.loading_confirmation:
        data['loading_confirmation'] = _loading_to_out(booking.loading_confirmation)
    if hasattr(booking, 'registration') and booking.registration:
        data['registration'] = _registration_to_out(booking.registration)
    if user:
        data['allowed_actions'] = _get_allowed_actions(booking, user)
    out = BookingApplicationOut(**data)
    return out


def _op_record_to_out(record):
    data = {
        'id': record.id,
        'action': record.action,
        'action_display': record.action_display,
        'operator': record.operator.username if record.operator else None,
        'operator_role': record.operator_role,
        'operator_role_display': _get_role_display(record.operator_role),
        'from_status': record.from_status,
        'to_status': record.to_status,
        'from_status_display': _get_status_display(record.from_status),
        'to_status_display': _get_status_display(record.to_status),
        'opinion': record.opinion,
        'remark': record.remark,
        'evidence': record.evidence,
        'exception_reason': record.exception_reason,
        'created_at': record.created_at,
    }
    out = OperationRecordOut(**data)
    return out


def _attachment_to_out(att):
    data = {
        'id': att.id,
        'file_name': att.file_name,
        'file_path': att.file_path,
        'file_size': att.file_size,
        'file_type': att.file_type,
        'uploaded_by': att.uploaded_by.username if att.uploaded_by else None,
        'uploaded_at': att.uploaded_at,
    }
    return AttachmentOut(**data)


def _loading_to_out(lc):
    data = {
        'id': lc.id,
        'loading_date': lc.loading_date,
        'loading_address': lc.loading_address,
        'container_no': lc.container_no,
        'seal_no': lc.seal_no,
        'driver_name': lc.driver_name,
        'driver_phone': lc.driver_phone,
        'truck_plate': lc.truck_plate,
        'actual_qty': lc.actual_qty,
        'actual_weight': lc.actual_weight,
        'actual_volume': lc.actual_volume,
        'packing_list_attached': lc.packing_list_attached,
        'commercial_invoice_attached': lc.commercial_invoice_attached,
        'confirmed': lc.confirmed,
        'confirmed_by': lc.confirmed_by.username if lc.confirmed_by else None,
        'confirmed_at': lc.confirmed_at,
        'opinion': lc.opinion,
        'evidence': lc.evidence,
        'remark': lc.remark,
        'created_at': lc.created_at,
        'updated_at': lc.updated_at,
    }
    return LoadingConfirmationOut(**data)


def _registration_to_out(reg):
    data = {
        'id': reg.id,
        'so_no': reg.so_no,
        'carrier': reg.carrier,
        'booking_fee': reg.booking_fee,
        'ocean_freight': reg.ocean_freight,
        'currency': reg.currency,
        'registered': reg.registered,
        'registered_by': reg.registered_by.username if reg.registered_by else None,
        'registered_at': reg.registered_at,
        'opinion': reg.opinion,
        'evidence': reg.evidence,
        'remark': reg.remark,
        'created_at': reg.created_at,
        'updated_at': reg.updated_at,
    }
    return BookingRegistrationOut(**data)


def _auth_check(request, allowed_roles=None):
    user = request.auth
    if not user:
        raise HttpError(401, '未登录')
    if allowed_roles:
        profile = _get_user_profile(user)
        if profile.role not in allowed_roles:
            raise HttpError(403, '{"failure_reason":"unauthorized","failure_detail":"权限不足：当前角色不允许执行此操作"}')
    return user


def _version_check(booking, version: int):
    if booking.version != version:
        raise HttpError(409, '{"failure_reason":"old_version","failure_detail":'
                            f'"版本冲突：当前版本为{booking.version}，您提交的版本为{version}，请刷新后重试"}}')


def _status_check(booking, allowed_statuses, action_display=''):
    if booking.status not in allowed_statuses:
        allowed = '、'.join(_get_status_display(s) for s in allowed_statuses)
        current = _get_status_display(booking.status)
        raise HttpError(400, '{"failure_reason":"status_conflict","failure_detail":'
                            f'"状态冲突：{action_display}要求状态为{allowed}，当前状态为{current}"}}')


@api.get('/auth/me', response=UserOut, auth=None)
def get_current_user(request):
    user = request.auth
    if not user:
        raise HttpError(401, '未登录')
    return _user_to_out(user)


@api.post('/auth/login', response=LoginOut, auth=None)
def login(request, payload: LoginIn):
    user = authenticate(username=payload.username, password=payload.password)
    if not user:
        raise HttpError(401, '用户名或密码错误')
    profile = _get_user_profile(user)
    token = f'token_{user.id}_{uuid.uuid4().hex[:16]}'
    request.session['user_id'] = user.id
    return LoginOut(token=token, user=_user_to_out(user))


@api.post('/auth/logout', auth=None)
def logout(request):
    request.session.flush()
    return {'message': '已退出登录'}


@api.get('/statistics', response=StatisticsOut)
def get_statistics(request):
    user = _auth_check(request)
    qs = BookingApplication.objects.all()
    stats = qs.aggregate(
        total=Count('id'),
        pending_review=Count('id', filter=Q(status=BookingStatus.PENDING_REVIEW)),
        review_passed=Count('id', filter=Q(status=BookingStatus.REVIEW_PASSED)),
        synced=Count('id', filter=Q(status=BookingStatus.SYNCED)),
        needs_correction=Count('id', filter=Q(status=BookingStatus.NEEDS_CORRECTION)),
        rejected=Count('id', filter=Q(status=BookingStatus.REJECTED)),
    )
    return StatisticsOut(**stats)


@api.get('/bookings', response=BookingListResponse)
def list_bookings(request, status: str = '', keyword: str = '', page: int = 1, page_size: int = 20):
    user = _auth_check(request)
    qs = BookingApplication.objects.all()

    if status:
        status_list = status.split(',')
        qs = qs.filter(status__in=status_list)

    if keyword:
        qs = qs.filter(
            Q(booking_no__icontains=keyword)
            | Q(customer_name__icontains=keyword)
            | Q(cargo_desc__icontains=keyword)
        )

    total = qs.count()
    start = (page - 1) * page_size
    end = start + page_size
    items = qs[start:end]

    return BookingListResponse(
        total=total,
        items=[_booking_to_out(b, user) for b in items],
    )


@api.get('/bookings/{booking_id}', response=BookingDetailOut)
def get_booking_detail(request, booking_id: int):
    user = _auth_check(request)
    try:
        booking = BookingApplication.objects.get(id=booking_id)
    except BookingApplication.DoesNotExist:
        raise HttpError(404, '订舱申请不存在')

    out = BookingDetailOut(**_booking_to_out(booking, user).model_dump())

    out.attachments = [_attachment_to_out(att) for att in booking.attachments.all()]

    records = []
    for rec in booking.operation_records.all():
        records.append(_op_record_to_out(rec))
    out.operation_records = records

    return out


@api.post('/bookings', response=BookingApplicationOut)
def create_booking(request, payload: BookingApplicationIn):
    user = _auth_check(request)
    if BookingApplication.objects.filter(booking_no=payload.booking_no).exists():
        raise HttpError(400, '订舱号已存在')

    with transaction.atomic():
        booking = BookingApplication.objects.create(
            **payload.model_dump(exclude_unset=True),
            status=BookingStatus.PENDING_REVIEW,
            version=1,
            sales_person=user,
            handler=user,
        )
        LoadingConfirmation.objects.create(booking=booking)
        BookingRegistration.objects.create(booking=booking)

        _add_op_record(
            booking=booking,
            action='create',
            action_display='创建订舱申请',
            operator=user,
            from_status='',
            to_status=BookingStatus.PENDING_REVIEW,
            remark='业务员创建订舱申请',
        )

    return _booking_to_out(booking)


@api.put('/bookings/{booking_id}', response=BookingApplicationOut)
def update_booking(request, booking_id: int, payload: BookingApplicationIn):
    user = _auth_check(request)
    try:
        booking = BookingApplication.objects.get(id=booking_id)
    except BookingApplication.DoesNotExist:
        raise HttpError(404, '订舱申请不存在')

    _status_check(booking, [BookingStatus.PENDING_REVIEW, BookingStatus.NEEDS_CORRECTION, BookingStatus.REVIEW_PASSED], '修改订舱信息')

    if booking.booking_no != payload.booking_no:
        if BookingApplication.objects.filter(booking_no=payload.booking_no).exists():
            raise HttpError(400, '订舱号已存在')

    with transaction.atomic():
        old_status = booking.status
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(booking, field, value)
        booking.version += 1
        booking.save()

        _add_op_record(
            booking=booking,
            action='update',
            action_display='更新订舱申请',
            operator=user,
            from_status=old_status,
            to_status=booking.status,
            remark='更新订舱基本信息',
        )

    return _booking_to_out(booking)


@api.put('/bookings/{booking_id}/loading', response=LoadingConfirmationOut)
def update_loading(request, booking_id: int, payload: LoadingConfirmationIn):
    user = _auth_check(request)
    try:
        booking = BookingApplication.objects.get(id=booking_id)
    except BookingApplication.DoesNotExist:
        raise HttpError(404, '订舱申请不存在')

    _status_check(booking, [BookingStatus.PENDING_REVIEW, BookingStatus.NEEDS_CORRECTION, BookingStatus.REVIEW_PASSED], '修改装柜信息')

    with transaction.atomic():
        lc, _ = LoadingConfirmation.objects.get_or_create(booking=booking)
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(lc, field, value)
        lc.save()

        booking.version += 1
        booking.save()

        _add_op_record(
            booking=booking,
            action='update_loading',
            action_display='更新装柜确认信息',
            operator=user,
            from_status=booking.status,
            to_status=booking.status,
            remark='更新装柜确认信息',
        )

    return _loading_to_out(lc)


@api.post('/bookings/{booking_id}/loading/confirm', response=LoadingConfirmationOut)
def confirm_loading(request, booking_id: int, payload: LoadingConfirmIn):
    user = _auth_check(request, allowed_roles=[Role.DOC_SUPERVISOR, Role.MANAGER])
    try:
        booking = BookingApplication.objects.get(id=booking_id)
    except BookingApplication.DoesNotExist:
        raise HttpError(404, '订舱申请不存在')

    _version_check(booking, payload.version)

    _status_check(booking, [BookingStatus.PENDING_REVIEW, BookingStatus.REVIEW_PASSED, BookingStatus.NEEDS_CORRECTION], '确认装柜')

    with transaction.atomic():
        lc, _ = LoadingConfirmation.objects.get_or_create(booking=booking)
        lc.confirmed = True
        lc.confirmed_by = user
        lc.confirmed_at = timezone.now()
        lc.opinion = payload.opinion
        lc.evidence = payload.evidence
        lc.remark = payload.remark
        lc.save()

        booking.version += 1
        booking.save()

        _add_op_record(
            booking=booking,
            action='confirm_loading',
            action_display='确认装柜',
            operator=user,
            from_status=booking.status,
            to_status=booking.status,
            opinion=payload.opinion,
            evidence=payload.evidence,
            remark=payload.remark or '装柜确认完成',
        )

    return _loading_to_out(lc)


@api.put('/bookings/{booking_id}/registration', response=BookingRegistrationOut)
def update_registration(request, booking_id: int, payload: BookingRegistrationIn):
    user = _auth_check(request)
    try:
        booking = BookingApplication.objects.get(id=booking_id)
    except BookingApplication.DoesNotExist:
        raise HttpError(404, '订舱申请不存在')

    _status_check(booking, [BookingStatus.PENDING_REVIEW, BookingStatus.NEEDS_CORRECTION, BookingStatus.REVIEW_PASSED], '修改登记信息')

    with transaction.atomic():
        reg, _ = BookingRegistration.objects.get_or_create(booking=booking)
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(reg, field, value)
        reg.save()

        booking.version += 1
        booking.save()

        _add_op_record(
            booking=booking,
            action='update_registration',
            action_display='更新订舱登记信息',
            operator=user,
            from_status=booking.status,
            to_status=booking.status,
            remark='更新订舱登记信息',
        )

    return _registration_to_out(reg)


@api.post('/bookings/{booking_id}/registration/register', response=BookingRegistrationOut)
def register_booking(request, booking_id: int, payload: RegistrationIn):
    user = _auth_check(request, allowed_roles=[Role.DOC_SUPERVISOR, Role.MANAGER])
    try:
        booking = BookingApplication.objects.get(id=booking_id)
    except BookingApplication.DoesNotExist:
        raise HttpError(404, '订舱申请不存在')

    _version_check(booking, payload.version)

    _status_check(booking, [BookingStatus.PENDING_REVIEW, BookingStatus.REVIEW_PASSED, BookingStatus.NEEDS_CORRECTION], '办理订舱登记')

    with transaction.atomic():
        reg, _ = BookingRegistration.objects.get_or_create(booking=booking)

        if payload.so_no:
            reg.so_no = payload.so_no
        if payload.carrier:
            reg.carrier = payload.carrier
        if payload.booking_fee:
            reg.booking_fee = payload.booking_fee
        if payload.ocean_freight:
            reg.ocean_freight = payload.ocean_freight
        if payload.currency:
            reg.currency = payload.currency

        reg.registered = True
        reg.registered_by = user
        reg.registered_at = timezone.now()
        reg.opinion = payload.opinion
        reg.evidence = payload.evidence
        reg.remark = payload.remark
        reg.save()

        booking.version += 1
        booking.save()

        _add_op_record(
            booking=booking,
            action='register',
            action_display='完成订舱登记',
            operator=user,
            from_status=booking.status,
            to_status=booking.status,
            opinion=payload.opinion,
            evidence=payload.evidence,
            remark=payload.remark or '订舱登记完成',
        )

    return _registration_to_out(reg)


@api.post('/bookings/{booking_id}/correction', response=BookingDetailOut)
def correct_booking(request, booking_id: int, payload: CorrectionIn):
    user = _auth_check(request, allowed_roles=[Role.SALES, Role.MANAGER])
    try:
        booking = BookingApplication.objects.get(id=booking_id)
    except BookingApplication.DoesNotExist:
        raise HttpError(404, '订舱申请不存在')

    _version_check(booking, payload.version)

    _status_check(booking, [BookingStatus.NEEDS_CORRECTION, BookingStatus.REJECTED], '补正')

    old_status = booking.status

    with transaction.atomic():
        for field, value in payload.booking_data.model_dump(exclude_unset=True).items():
            setattr(booking, field, value)

        booking.last_handler = booking.handler
        booking.last_opinion = payload.opinion
        booking.handler = user
        booking.status = BookingStatus.PENDING_REVIEW
        booking.version += 1
        booking.save()

        if payload.loading_data:
            lc, _ = LoadingConfirmation.objects.get_or_create(booking=booking)
            for field, value in payload.loading_data.model_dump(exclude_unset=True).items():
                setattr(lc, field, value)
            lc.save()

        _add_op_record(
            booking=booking,
            action='correction',
            action_display='补正订舱申请',
            operator=user,
            from_status=old_status,
            to_status=BookingStatus.PENDING_REVIEW,
            opinion=payload.opinion,
            remark=payload.remark,
        )

    return get_booking_detail(request, booking_id)


@api.post('/bookings/{booking_id}/review', response=BookingDetailOut)
def review_booking(request, booking_id: int, payload: ReviewIn):
    user = _auth_check(request, allowed_roles=[Role.DOC_SUPERVISOR, Role.MANAGER])
    try:
        booking = BookingApplication.objects.get(id=booking_id)
    except BookingApplication.DoesNotExist:
        raise HttpError(404, '订舱申请不存在')

    _version_check(booking, payload.version)

    _status_check(booking, [BookingStatus.PENDING_REVIEW, BookingStatus.NEEDS_CORRECTION], '审核')

    old_status = booking.status

    with transaction.atomic():
        booking.last_handler = booking.handler
        booking.last_opinion = payload.opinion
        booking.handler = user

        if payload.passed:
            booking.status = BookingStatus.REVIEW_PASSED
            action = 'review_pass'
            action_display = '审核通过'
        else:
            booking.status = BookingStatus.NEEDS_CORRECTION
            action = 'review_reject'
            action_display = '审核驳回（待补正）'

        booking.version += 1
        booking.save()

        _add_op_record(
            booking=booking,
            action=action,
            action_display=action_display,
            operator=user,
            from_status=old_status,
            to_status=booking.status,
            opinion=payload.opinion,
            evidence=payload.evidence,
            remark=payload.remark,
        )

    return get_booking_detail(request, booking_id)


@api.post('/bookings/{booking_id}/handle', response=BookingDetailOut)
def handle_booking(request, booking_id: int, payload: HandleIn):
    user = _auth_check(request)
    profile = _get_user_profile(user)

    try:
        booking = BookingApplication.objects.get(id=booking_id)
    except BookingApplication.DoesNotExist:
        raise HttpError(404, '订舱申请不存在')

    _version_check(booking, payload.version)

    handle_rules = {
        'sync': ACTION_RULES['sync'],
        'reject': ACTION_RULES['reject'],
    }

    if payload.action not in handle_rules:
        raise HttpError(400, '{"failure_reason":"validation_error","failure_detail":"无效的操作类型"}')

    rule = handle_rules[payload.action]

    if profile.role not in rule['roles']:
        raise HttpError(403, '{"failure_reason":"unauthorized","failure_detail":'
                            f'"权限不足：{rule["display"]}需要角色为{"、".join(_get_role_display(r) for r in rule["roles"])}，当前角色为{_get_role_display(profile.role)}"}}')

    _status_check(booking, rule['from_statuses'], rule['display'])

    old_status = booking.status
    new_status = rule['to_status']

    with transaction.atomic():
        booking.last_handler = booking.handler
        booking.last_opinion = payload.opinion
        booking.handler = user
        booking.status = new_status

        if payload.action == 'sync':
            booking.synced_at = timezone.now()

        booking.version += 1
        booking.save()

        _add_op_record(
            booking=booking,
            action=payload.action,
            action_display=rule['display'],
            operator=user,
            from_status=old_status,
            to_status=new_status,
            opinion=payload.opinion,
            evidence=payload.evidence,
            remark=payload.remark,
        )

    return get_booking_detail(request, booking_id)


@api.get('/bookings/{booking_id}/attachments', response=List[AttachmentOut])
def list_attachments(request, booking_id: int):
    user = _auth_check(request)
    try:
        booking = BookingApplication.objects.get(id=booking_id)
    except BookingApplication.DoesNotExist:
        raise HttpError(404, '订舱申请不存在')

    return [_attachment_to_out(att) for att in booking.attachments.all()]


@api.post('/bookings/{booking_id}/attachments', response=AttachmentOut)
def upload_attachment(request, booking_id: int, file: UploadedFile = File(...), remark: str = Form('')):
    user = _auth_check(request)
    try:
        booking = BookingApplication.objects.get(id=booking_id)
    except BookingApplication.DoesNotExist:
        raise HttpError(404, '订舱申请不存在')

    ext = os.path.splitext(file.name)[1]
    saved_name = f'{uuid.uuid4().hex}{ext}'
    saved_path = ATTACHMENT_DIR / saved_name

    with transaction.atomic():
        with open(saved_path, 'wb') as f:
            f.write(file.read())

        att = Attachment.objects.create(
            booking=booking,
            file_name=file.name,
            file_path=f'attachments/{saved_name}',
            file_size=file.size,
            file_type=file.content_type or '',
            uploaded_by=user,
        )

        booking.version += 1
        booking.save()

        _add_op_record(
            booking=booking,
            action='upload_attachment',
            action_display='上传附件',
            operator=user,
            from_status=booking.status,
            to_status=booking.status,
            remark=f'上传附件: {file.name}',
        )

    return _attachment_to_out(att)


@api.post('/batch/import', response=BatchImportResult)
def batch_import(request, file: UploadedFile = File(...)):
    user = _auth_check(request)

    import_no = f'IMP{timezone.now().strftime("%Y%m%d%H%M%S")}{uuid.uuid4().hex[:4].upper()}'
    saved_name = f'{import_no}_{file.name}'
    saved_path = IMPORT_DIR / saved_name

    with open(saved_path, 'wb') as f:
        f.write(file.read())

    book_data = _parse_import_file(saved_path, file.name)

    with transaction.atomic():
        batch = BatchImport.objects.create(
            import_no=import_no,
            file_name=file.name,
            total_count=len(book_data),
            imported_by=user,
        )

        success_count = 0
        fail_count = 0
        new_count = 0
        overwrite_count = 0
        conflict_count = 0
        items_out = []

        for idx, row_data in enumerate(book_data, start=1):
            booking_no = row_data.get('booking_no', '')
            raw_data = dict(row_data)
            if not booking_no:
                fail_count += 1
                item = BatchImportItem.objects.create(
                    batch=batch,
                    booking_no=f'行{idx}_无订舱号',
                    row_index=idx,
                    raw_data=raw_data,
                    result_type=ImportResultType.FAILED,
                    failure_reason=FailureReason.VALIDATION_ERROR,
                    failure_detail='缺少订舱号',
                )
                items_out.append(_import_item_to_out(item))
                continue

            existing = BookingApplication.objects.filter(booking_no=booking_no).first()

            try:
                if existing:
                    if existing.status not in [BookingStatus.PENDING_REVIEW, BookingStatus.NEEDS_CORRECTION]:
                        conflict_count += 1
                        fail_count += 1
                        item = BatchImportItem.objects.create(
                            batch=batch,
                            booking_no=booking_no,
                            row_index=idx,
                            raw_data=raw_data,
                            result_type=ImportResultType.CONFLICT,
                            failure_reason=FailureReason.STATUS_CONFLICT,
                            failure_detail=f'当前状态为{existing.get_status_display()}，无法覆盖',
                            booking=existing,
                        )
                        items_out.append(_import_item_to_out(item))
                        continue

                    old_status = existing.status
                    for key, val in row_data.items():
                        if hasattr(existing, key) and key not in ['id', 'booking_no', 'version', 'status']:
                            if val is not None and val != '':
                                setattr(existing, key, val)
                    existing.version += 1
                    existing.save()

                    _add_op_record(
                        booking=existing,
                        action='batch_overwrite',
                        action_display='批量导入覆盖',
                        operator=user,
                        from_status=old_status,
                        to_status=existing.status,
                        remark=f'批量导入覆盖，来源批次：{import_no}',
                    )

                    overwrite_count += 1
                    success_count += 1
                    item = BatchImportItem.objects.create(
                        batch=batch,
                        booking_no=booking_no,
                        row_index=idx,
                        raw_data=raw_data,
                        result_type=ImportResultType.OVERWRITE,
                        booking=existing,
                    )
                    items_out.append(_import_item_to_out(item))

                else:
                    valid_data = {}
                    for key, val in row_data.items():
                        if hasattr(BookingApplication, key) and val is not None and val != '':
                            valid_data[key] = val

                    new_booking = BookingApplication.objects.create(
                        **valid_data,
                        status=BookingStatus.PENDING_REVIEW,
                        version=1,
                        sales_person=user,
                        handler=user,
                    )
                    LoadingConfirmation.objects.create(booking=new_booking)
                    BookingRegistration.objects.create(booking=new_booking)

                    _add_op_record(
                        booking=new_booking,
                        action='batch_create',
                        action_display='批量导入新增',
                        operator=user,
                        from_status='',
                        to_status=BookingStatus.PENDING_REVIEW,
                        remark=f'批量导入新增，来源批次：{import_no}',
                    )

                    new_count += 1
                    success_count += 1
                    item = BatchImportItem.objects.create(
                        batch=batch,
                        booking_no=booking_no,
                        row_index=idx,
                        raw_data=raw_data,
                        result_type=ImportResultType.NEW,
                        booking=new_booking,
                    )
                    items_out.append(_import_item_to_out(item))

            except Exception as e:
                fail_count += 1
                item = BatchImportItem.objects.create(
                    batch=batch,
                    booking_no=booking_no,
                    row_index=idx,
                    raw_data=raw_data,
                    result_type=ImportResultType.FAILED,
                    failure_reason=FailureReason.VALIDATION_ERROR,
                    failure_detail=str(e),
                )
                items_out.append(_import_item_to_out(item))

        batch.success_count = success_count
        batch.fail_count = fail_count
        batch.save()

    return BatchImportResult(
        import_id=batch.id,
        import_no=import_no,
        total=len(book_data),
        success=success_count,
        failed=fail_count,
        new_count=new_count,
        overwrite_count=overwrite_count,
        conflict_count=conflict_count,
        items=items_out,
    )


def _parse_import_file(file_path, file_name):
    ext = os.path.splitext(file_name)[1].lower()
    if ext in ['.xlsx', '.xls']:
        return _parse_excel(file_path)
    elif ext == '.csv':
        return _parse_csv(file_path)
    else:
        return []


def _parse_excel(file_path):
    try:
        import openpyxl
        wb = openpyxl.load_workbook(file_path)
        ws = wb.active
        headers = []
        rows = []
        for row_idx, row in enumerate(ws.iter_rows(values_only=True), start=1):
            if row_idx == 1:
                headers = [str(c).strip() if c else '' for c in row]
                continue
            row_dict = {}
            for i, val in enumerate(row):
                if i < len(headers):
                    key = _header_to_field(headers[i])
                    if key:
                        row_dict[key] = val if val is not None else ''
            rows.append(row_dict)
        return rows
    except ImportError:
        return []


def _parse_csv(file_path):
    import csv
    rows = []
    with open(file_path, 'r', encoding='utf-8-sig') as f:
        reader = csv.DictReader(f)
        for row in reader:
            row_dict = {}
            for header, val in row.items():
                key = _header_to_field(header.strip())
                if key:
                    row_dict[key] = val if val is not None else ''
            rows.append(row_dict)
    return rows


def _header_to_field(header):
    mapping = {
        '订舱号': 'booking_no',
        'booking_no': 'booking_no',
        '客户名称': 'customer_name',
        'customer_name': 'customer_name',
        '发货人': 'shipper',
        'shipper': 'shipper',
        '收货人': 'consignee',
        'consignee': 'consignee',
        '通知人': 'notify_party',
        'notify_party': 'notify_party',
        '装货港': 'pol',
        'pol': 'pol',
        '卸货港': 'pod',
        'pod': 'pod',
        '目的地': 'final_dest',
        'final_dest': 'final_dest',
        '船名': 'vessel',
        'vessel': 'vessel',
        '航次': 'voyage',
        'voyage': 'voyage',
        '柜型': 'container_type',
        'container_type': 'container_type',
        '柜量': 'container_qty',
        'container_qty': 'container_qty',
        '货物描述': 'cargo_desc',
        'cargo_desc': 'cargo_desc',
        '重量': 'weight',
        'weight': 'weight',
        '体积': 'volume',
        'volume': 'volume',
    }
    return mapping.get(header, '')


def _import_item_to_out(item):
    data = {
        'id': item.id,
        'booking_no': item.booking_no,
        'row_index': item.row_index,
        'raw_data': item.raw_data,
        'result_type': item.result_type,
        'result_type_display': _get_result_type_display(item.result_type),
        'failure_reason': item.failure_reason,
        'failure_reason_display': _get_failure_reason_display(item.failure_reason) if item.failure_reason else '',
        'failure_detail': item.failure_detail,
        'retry_count': item.retry_count,
    }
    return BatchImportItemOut(**data)


@api.get('/batch/imports', response=List[BatchImportOut])
def list_imports(request, page: int = 1, page_size: int = 20):
    user = _auth_check(request)
    qs = BatchImport.objects.all()
    total = qs.count()
    start = (page - 1) * page_size
    items = qs[start:start + page_size]
    result = []
    for batch in items:
        data = {
            'id': batch.id,
            'import_no': batch.import_no,
            'file_name': batch.file_name,
            'total_count': batch.total_count,
            'success_count': batch.success_count,
            'fail_count': batch.fail_count,
            'imported_by': batch.imported_by.username if batch.imported_by else None,
            'imported_at': batch.imported_at,
            'items': [_import_item_to_out(item) for item in batch.items.all()],
        }
        result.append(BatchImportOut(**data))
    return result


@api.get('/batch/imports/{import_id}', response=BatchImportOut)
def get_import_detail(request, import_id: int):
    user = _auth_check(request)
    try:
        batch = BatchImport.objects.get(id=import_id)
    except BatchImport.DoesNotExist:
        raise HttpError(404, '导入批次不存在')

    data = {
        'id': batch.id,
        'import_no': batch.import_no,
        'file_name': batch.file_name,
        'total_count': batch.total_count,
        'success_count': batch.success_count,
        'fail_count': batch.fail_count,
        'imported_by': batch.imported_by.username if batch.imported_by else None,
        'imported_at': batch.imported_at,
        'items': [_import_item_to_out(item) for item in batch.items.all()],
    }
    return BatchImportOut(**data)


@api.post('/batch/imports/{import_id}/retry', response=BatchImportResult)
def retry_import_items(request, import_id: int, payload: BatchRetryIn):
    user = _auth_check(request)
    try:
        batch = BatchImport.objects.get(id=import_id)
    except BatchImport.DoesNotExist:
        raise HttpError(404, '导入批次不存在')

    qs = BatchImportItem.objects.filter(batch=batch, id__in=payload.item_ids)
    items_to_retry = list(qs)

    if not items_to_retry:
        raise HttpError(400, '没有可重试的项')

    success_count = 0
    fail_count = 0
    new_count = 0
    overwrite_count = 0
    conflict_count = 0
    items_out = []

    with transaction.atomic():
        for item in items_to_retry:
            item.retry_count += 1
            item.last_retry_at = timezone.now()

            retry_no = item.retry_count
            result_type = item.result_type
            failure_reason = item.failure_reason
            failure_detail = item.failure_detail

            try:
                raw_data = item.raw_data or {}
                existing = BookingApplication.objects.filter(booking_no=item.booking_no).first()

                if existing:
                    if existing.status not in [BookingStatus.PENDING_REVIEW, BookingStatus.NEEDS_CORRECTION]:
                        conflict_count += 1
                        fail_count += 1
                        result_type = ImportResultType.CONFLICT
                        failure_reason = FailureReason.STATUS_CONFLICT
                        failure_detail = f'当前状态为{existing.get_status_display()}，无法覆盖'
                    else:
                        old_status = existing.status
                        for key, val in raw_data.items():
                            if hasattr(existing, key) and key not in ['id', 'booking_no', 'version', 'status']:
                                if val is not None and val != '':
                                    setattr(existing, key, val)
                        existing.version += 1
                        existing.save()
                        _add_op_record(
                            booking=existing,
                            action='batch_retry_overwrite',
                            action_display='批量重试覆盖',
                            operator=user,
                            from_status=old_status,
                            to_status=existing.status,
                            remark=f'批量重试覆盖，来源批次：{batch.import_no}，第{retry_no}次重试',
                        )
                        overwrite_count += 1
                        success_count += 1
                        result_type = ImportResultType.OVERWRITE
                        failure_reason = ''
                        failure_detail = ''
                        item.booking = existing
                else:
                    valid_data = {}
                    for key, val in raw_data.items():
                        if hasattr(BookingApplication, key) and val is not None and val != '':
                            valid_data[key] = val
                    if 'booking_no' not in valid_data:
                        valid_data['booking_no'] = item.booking_no
                    new_booking = BookingApplication.objects.create(
                        **valid_data,
                        status=BookingStatus.PENDING_REVIEW,
                        version=1,
                        sales_person=user,
                        handler=user,
                    )
                    LoadingConfirmation.objects.create(booking=new_booking)
                    BookingRegistration.objects.create(booking=new_booking)
                    _add_op_record(
                        booking=new_booking,
                        action='batch_retry_create',
                        action_display='批量重试新增',
                        operator=user,
                        from_status='',
                        to_status=BookingStatus.PENDING_REVIEW,
                        remark=f'批量重试新增，来源批次：{batch.import_no}，第{retry_no}次重试',
                    )
                    item.booking = new_booking
                    new_count += 1
                    success_count += 1
                    result_type = ImportResultType.NEW
                    failure_reason = ''
                    failure_detail = ''

            except Exception as e:
                fail_count += 1
                result_type = ImportResultType.FAILED
                failure_reason = FailureReason.VALIDATION_ERROR
                failure_detail = str(e)

            item.result_type = result_type
            item.failure_reason = failure_reason
            item.failure_detail = failure_detail
            item.save()

            BatchRetryRecord.objects.create(
                import_item=item,
                retry_no=retry_no,
                result_type=result_type,
                failure_reason=failure_reason,
                failure_detail=failure_detail,
                retried_by=user,
            )

            items_out.append(_import_item_to_out(item))

        all_items = list(batch.items.all())
        batch.success_count = sum(1 for i in all_items if i.result_type in [ImportResultType.NEW, ImportResultType.OVERWRITE])
        batch.fail_count = sum(1 for i in all_items if i.result_type in [ImportResultType.CONFLICT, ImportResultType.FAILED])
        batch.save()

    return BatchImportResult(
        import_id=batch.id,
        import_no=batch.import_no,
        total=len(items_to_retry),
        success=success_count,
        failed=fail_count,
        new_count=new_count,
        overwrite_count=overwrite_count,
        conflict_count=conflict_count,
        items=items_out,
    )


@api.get('/batch/imports/{import_id}/items/{item_id}/retries')
def get_item_retries(request, import_id: int, item_id: int):
    user = _auth_check(request)
    try:
        item = BatchImportItem.objects.get(id=item_id, batch_id=import_id)
    except BatchImportItem.DoesNotExist:
        raise HttpError(404, '导入项不存在')

    records = []
    for rec in item.retry_records.all():
        records.append({
            'id': rec.id,
            'retry_no': rec.retry_no,
            'result_type': rec.result_type,
            'result_type_display': _get_result_type_display(rec.result_type),
            'failure_reason': rec.failure_reason,
            'failure_reason_display': _get_failure_reason_display(rec.failure_reason),
            'failure_detail': rec.failure_detail,
            'retried_by': rec.retried_by.username if rec.retried_by else '',
            'retried_at': rec.retried_at,
        })
    return records


@api.get('/users', response=List[UserOut])
def list_users(request):
    user = _auth_check(request)
    users = User.objects.filter(is_active=True)
    return [_user_to_out(u) for u in users]
