from datetime import timedelta
from typing import List, Optional

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from ninja import NinjaAPI, Schema

from .models import (
    OutboundOrder, OrderItem, Evidence, StatusLog, OperationLog,
    User, OrderStatus, ProcessStage, WarningLevel, Role,
)

api = NinjaAPI(title='仓储配送中心-月底集中处理出库单系统', version='1.0.0')


class UserOut(Schema):
    id: int
    username: str
    name: str
    role: str
    role_label: str


class OrderItemOut(Schema):
    id: int
    sku: str
    product_name: str
    quantity: int
    unit_price: float
    picked_quantity: int
    reviewed_quantity: int


class EvidenceOut(Schema):
    id: int
    stage: str
    stage_label: str
    evidence_type: str
    evidence_value: str
    operator: str
    created_at: str


class StatusLogOut(Schema):
    id: int
    from_status: str
    from_status_label: str
    to_status: str
    to_status_label: str
    from_stage: str
    from_stage_label: str
    to_stage: str
    to_stage_label: str
    operator: str
    operator_role: str
    operator_role_label: str
    remark: str
    created_at: str


class OperationLogOut(Schema):
    id: int
    stage: str
    stage_label: str
    action: str
    operator: str
    operator_role: str
    operator_role_label: str
    detail: str
    created_at: str


class OrderOut(Schema):
    id: int
    order_no: str
    customer_name: str
    total_amount: float
    total_quantity: int
    status: str
    status_label: str
    current_stage: str
    current_stage_label: str
    responsible_person: str
    deadline: str
    warning_level: str
    warning_level_label: str
    is_picking_done: bool
    is_review_done: bool
    is_handover_done: bool
    exception_reason: str
    return_reason: str
    return_operator: str
    created_at: str
    updated_at: str


class OrderDetailOut(OrderOut):
    items: List[OrderItemOut]
    evidences: List[EvidenceOut]
    status_logs: List[StatusLogOut]
    operation_logs: List[OperationLogOut]


class StatisticsOut(Schema):
    total: int
    pending_submit: int
    returned: int
    resubmitted: int
    picking_stage: int
    review_stage: int
    handover_stage: int
    warning_normal: int
    warning_warning: int
    warning_urgent: int
    warning_overdue: int


class PickingSubmitIn(Schema):
    operator: str
    items: List[dict]
    evidence_type: str
    evidence_value: str
    exception_reason: Optional[str] = ''
    remark: Optional[str] = ''


class ReviewSubmitIn(Schema):
    operator: str
    items: List[dict]
    evidence_type: str
    evidence_value: str
    exception_reason: Optional[str] = ''
    remark: Optional[str] = ''


class HandoverSubmitIn(Schema):
    operator: str
    evidence_type: str
    evidence_value: str
    exception_reason: Optional[str] = ''
    remark: Optional[str] = ''


class ReturnOrderIn(Schema):
    operator: str
    return_reason: str
    current_stage: str
    exception_reason: Optional[str] = ''
    evidence_type: Optional[str] = ''
    evidence_value: Optional[str] = ''


class ResubmitIn(Schema):
    operator: str
    remark: Optional[str] = ''
    exception_reason: Optional[str] = ''
    evidence_type: Optional[str] = ''
    evidence_value: Optional[str] = ''


class BatchReturnIn(Schema):
    operator: str
    order_ids: List[int]
    return_reason: str
    current_stage: str
    exception_reason: Optional[str] = ''
    evidence_type: Optional[str] = 'remark'
    evidence_value: Optional[str] = ''


def _format_time(dt):
    return dt.strftime('%Y-%m-%d %H:%M:%S') if dt else ''


def _serialize_order(order: OutboundOrder) -> dict:
    return {
        'id': order.id,
        'order_no': order.order_no,
        'customer_name': order.customer_name,
        'total_amount': float(order.total_amount),
        'total_quantity': order.total_quantity,
        'status': order.status,
        'status_label': order.get_status_display(),
        'current_stage': order.current_stage,
        'current_stage_label': order.get_current_stage_display(),
        'responsible_person': order.responsible_person,
        'deadline': _format_time(order.deadline),
        'warning_level': order.warning_level,
        'warning_level_label': order.get_warning_level_display(),
        'is_picking_done': order.is_picking_done,
        'is_review_done': order.is_review_done,
        'is_handover_done': order.is_handover_done,
        'exception_reason': order.exception_reason,
        'return_reason': order.return_reason,
        'return_operator': order.return_operator,
        'created_at': _format_time(order.created_at),
        'updated_at': _format_time(order.updated_at),
    }


def _serialize_item(item: OrderItem) -> dict:
    return {
        'id': item.id,
        'sku': item.sku,
        'product_name': item.product_name,
        'quantity': item.quantity,
        'unit_price': float(item.unit_price),
        'picked_quantity': item.picked_quantity,
        'reviewed_quantity': item.reviewed_quantity,
    }


def _serialize_evidence(e: Evidence) -> dict:
    return {
        'id': e.id,
        'stage': e.stage,
        'stage_label': e.get_stage_display(),
        'evidence_type': e.evidence_type,
        'evidence_value': e.evidence_value,
        'operator': e.operator,
        'created_at': _format_time(e.created_at),
    }


def _serialize_status_log(log: StatusLog) -> dict:
    return {
        'id': log.id,
        'from_status': log.from_status,
        'from_status_label': dict(OrderStatus.choices).get(log.from_status, ''),
        'to_status': log.to_status,
        'to_status_label': log.get_to_status_display(),
        'from_stage': log.from_stage,
        'from_stage_label': dict(ProcessStage.choices).get(log.from_stage, ''),
        'to_stage': log.to_stage,
        'to_stage_label': dict(ProcessStage.choices).get(log.to_stage, ''),
        'operator': log.operator,
        'operator_role': log.operator_role,
        'operator_role_label': dict(Role.choices).get(log.operator_role, ''),
        'remark': log.remark,
        'created_at': _format_time(log.created_at),
    }


def _serialize_operation_log(log: OperationLog) -> dict:
    return {
        'id': log.id,
        'stage': log.stage,
        'stage_label': log.get_stage_display(),
        'action': log.action,
        'operator': log.operator,
        'operator_role': log.operator_role,
        'operator_role_label': dict(Role.choices).get(log.operator_role, ''),
        'detail': log.detail,
        'created_at': _format_time(log.created_at),
    }


def _get_user_role(username: str) -> str:
    try:
        user = User.objects.get(username=username)
        return user.role
    except User.DoesNotExist:
        return Role.WAREHOUSE_KEEPER


def _get_user_name(username: str) -> str:
    try:
        user = User.objects.get(username=username)
        return user.name
    except User.DoesNotExist:
        return username


def _check_permission(user_role: str, allowed_roles: list) -> tuple:
    if user_role not in allowed_roles:
        role_labels = {
            Role.WAREHOUSE_KEEPER: '库管员',
            Role.WAREHOUSE_SUPERVISOR: '仓储主管',
            Role.OPERATION_MANAGER: '运营经理',
        }
        allowed_labels = [role_labels.get(r, r) for r in allowed_roles]
        return False, f'权限不足，只有 {"/".join(allowed_labels)} 可以执行此操作'
    return True, ''


def _check_stage_order(order: OutboundOrder, target_stage: str) -> tuple:
    stage_order = [
        ProcessStage.PICKING,
        ProcessStage.REVIEW_PACKING,
        ProcessStage.OUTBOUND_HANDOVER,
    ]
    stage_names = {
        ProcessStage.PICKING: '拣货任务',
        ProcessStage.REVIEW_PACKING: '复核打包',
        ProcessStage.OUTBOUND_HANDOVER: '出库交接',
    }
    target_idx = stage_order.index(target_stage)
    current_idx = stage_order.index(order.current_stage)

    if target_idx < current_idx:
        return False, f'不能回退到 {stage_names[target_stage]} 环节'

    if target_idx > current_idx:
        if target_stage == ProcessStage.REVIEW_PACKING and not order.is_picking_done:
            return False, '请先完成拣货任务'
        if target_stage == ProcessStage.OUTBOUND_HANDOVER and not order.is_review_done:
            return False, '请先完成复核打包'
        return False, f'不能跳环节处理，请先完成 {stage_names[order.current_stage]}'

    return True, ''


def _add_status_log(order, old_status, new_status, old_stage, new_stage, operator, operator_role, remark=''):
    StatusLog.objects.create(
        order=order,
        from_status=old_status,
        to_status=new_status,
        from_stage=old_stage,
        to_stage=new_stage,
        operator=operator,
        operator_role=operator_role,
        remark=remark,
    )


def _add_operation_log(order, stage, action, operator, operator_role, detail=''):
    OperationLog.objects.create(
        order=order,
        stage=stage,
        action=action,
        operator=operator,
        operator_role=operator_role,
        detail=detail,
    )


def _add_evidence(order, stage, evidence_type, evidence_value, operator):
    if evidence_type and evidence_value:
        Evidence.objects.create(
            order=order,
            stage=stage,
            evidence_type=evidence_type,
            evidence_value=evidence_value,
            operator=operator,
        )


@api.get('/users', response=List[UserOut], tags=['用户'])
def list_users(request):
    users = User.objects.all()
    result = []
    for u in users:
        result.append({
            'id': u.id,
            'username': u.username,
            'name': u.name,
            'role': u.role,
            'role_label': u.get_role_display(),
        })
    return result


@api.get('/users/{username}', response=UserOut, tags=['用户'])
def get_user(request, username: str):
    u = User.objects.get(username=username)
    return {
        'id': u.id,
        'username': u.username,
        'name': u.name,
        'role': u.role,
        'role_label': u.get_role_display(),
    }


@api.get('/orders', response=List[OrderOut], tags=['出库单'])
def list_orders(
    request,
    status: Optional[str] = None,
    stage: Optional[str] = None,
    warning_level: Optional[str] = None,
    responsible: Optional[str] = None,
    keyword: Optional[str] = None,
):
    qs = OutboundOrder.objects.all()
    if status:
        qs = qs.filter(status=status)
    if stage:
        qs = qs.filter(current_stage=stage)
    if warning_level:
        qs = qs.filter(warning_level=warning_level)
    if responsible:
        qs = qs.filter(responsible_person=responsible)
    if keyword:
        qs = qs.filter(
            Q(order_no__icontains=keyword) | Q(customer_name__icontains=keyword)
        )
    for order in qs:
        order.update_warning_level()
    return [_serialize_order(o) for o in qs]


@api.get('/orders/{order_id}', response=OrderDetailOut, tags=['出库单'])
def get_order(request, order_id: int):
    order = OutboundOrder.objects.get(pk=order_id)
    order.update_warning_level()
    data = _serialize_order(order)
    data['items'] = [_serialize_item(i) for i in order.items.all()]
    data['evidences'] = [_serialize_evidence(e) for e in order.evidences.all()]
    data['status_logs'] = [_serialize_status_log(l) for l in order.status_logs.all()]
    data['operation_logs'] = [_serialize_operation_log(l) for l in order.operation_logs.all()]
    return data


@api.get('/statistics', response=StatisticsOut, tags=['统计'])
def get_statistics(request):
    qs = OutboundOrder.objects.all()
    for order in qs:
        order.update_warning_level()

    return {
        'total': qs.count(),
        'pending_submit': qs.filter(status=OrderStatus.PENDING_SUBMIT).count(),
        'returned': qs.filter(status=OrderStatus.RETURNED).count(),
        'resubmitted': qs.filter(status=OrderStatus.RESUBMITTED).count(),
        'picking_stage': qs.filter(current_stage=ProcessStage.PICKING).count(),
        'review_stage': qs.filter(current_stage=ProcessStage.REVIEW_PACKING).count(),
        'handover_stage': qs.filter(current_stage=ProcessStage.OUTBOUND_HANDOVER).count(),
        'warning_normal': qs.filter(warning_level=WarningLevel.NORMAL).count(),
        'warning_warning': qs.filter(warning_level=WarningLevel.WARNING).count(),
        'warning_urgent': qs.filter(warning_level=WarningLevel.URGENT).count(),
        'warning_overdue': qs.filter(warning_level=WarningLevel.OVERDUE).count(),
    }


@api.post('/orders/{order_id}/picking/submit', tags=['拣货任务'])
def submit_picking(request, order_id: int, payload: PickingSubmitIn):
    with transaction.atomic():
        order = OutboundOrder.objects.select_for_update().get(pk=order_id)

        user_role = _get_user_role(payload.operator)
        operator_name = _get_user_name(payload.operator)
        old_status = order.status
        old_stage = order.current_stage

        if order.status == OrderStatus.RETURNED:
            return {'success': False, 'message': '单据已退回，请先重新提交'}

        ok, msg = _check_permission(user_role, [Role.WAREHOUSE_KEEPER])
        if not ok:
            _add_operation_log(
                order, ProcessStage.PICKING, '权限拦截-拣货提交',
                operator_name, user_role,
                f'尝试提交拣货被拦截：{msg}'
            )
            order.save()
            return {'success': False, 'message': msg}

        ok, msg = _check_stage_order(order, ProcessStage.PICKING)
        if not ok:
            _add_operation_log(
                order, ProcessStage.PICKING, '环节拦截-拣货提交',
                operator_name, user_role,
                f'尝试提交拣货被拦截：{msg}'
            )
            order.save()
            return {'success': False, 'message': msg}

        for item_data in payload.items:
            item = order.items.get(pk=item_data['id'])
            item.picked_quantity = item_data.get('picked_quantity', item.quantity)
            item.save()

        _add_evidence(
            order, ProcessStage.PICKING,
            payload.evidence_type, payload.evidence_value, operator_name
        )

        all_picked = all(i.picked_quantity >= i.quantity for i in order.items.all())
        order.is_picking_done = all_picked

        exception_items = [i for i in order.items.all() if i.picked_quantity < i.quantity]
        if exception_items:
            auto_exception = f'拣货缺件：{", ".join([i.product_name for i in exception_items])}'
            if payload.exception_reason:
                order.exception_reason = f'{auto_exception}；{payload.exception_reason}'
            else:
                order.exception_reason = auto_exception
        else:
            if payload.exception_reason:
                order.exception_reason = payload.exception_reason
            elif '拣货' in (order.exception_reason or ''):
                parts = [p for p in order.exception_reason.split('；') if '拣货' not in p]
                order.exception_reason = '；'.join(parts)

        new_status = order.status
        new_stage = order.current_stage
        stage_changed = False

        if all_picked and order.current_stage == ProcessStage.PICKING:
            old_stage_val = order.current_stage
            order.current_stage = ProcessStage.REVIEW_PACKING
            new_stage = order.current_stage
            stage_changed = True

            _add_status_log(
                order, old_status, new_status,
                old_stage_val, new_stage,
                operator_name, user_role,
                f'拣货完成，推进到复核打包环节'
            )

        _add_operation_log(
            order, ProcessStage.PICKING, '拣货提交',
            operator_name, user_role,
            payload.remark or f'拣货完成，共{order.items.count()}个SKU，异常：{order.exception_reason or "无"}'
        )

        order.save()

    return {'success': True, 'order': _serialize_order(order)}


@api.post('/orders/{order_id}/review/submit', tags=['复核打包'])
def submit_review(request, order_id: int, payload: ReviewSubmitIn):
    with transaction.atomic():
        order = OutboundOrder.objects.select_for_update().get(pk=order_id)

        user_role = _get_user_role(payload.operator)
        operator_name = _get_user_name(payload.operator)
        old_status = order.status
        old_stage = order.current_stage

        if order.status == OrderStatus.RETURNED:
            return {'success': False, 'message': '单据已退回，请先重新提交'}

        ok, msg = _check_permission(user_role, [Role.WAREHOUSE_KEEPER])
        if not ok:
            _add_operation_log(
                order, ProcessStage.REVIEW_PACKING, '权限拦截-复核提交',
                operator_name, user_role,
                f'尝试提交复核被拦截：{msg}'
            )
            order.save()
            return {'success': False, 'message': msg}

        ok, msg = _check_stage_order(order, ProcessStage.REVIEW_PACKING)
        if not ok:
            _add_operation_log(
                order, ProcessStage.REVIEW_PACKING, '环节拦截-复核提交',
                operator_name, user_role,
                f'尝试提交复核被拦截：{msg}'
            )
            order.save()
            return {'success': False, 'message': msg}

        for item_data in payload.items:
            item = order.items.get(pk=item_data['id'])
            item.reviewed_quantity = item_data.get('reviewed_quantity', item.picked_quantity)
            item.save()

        _add_evidence(
            order, ProcessStage.REVIEW_PACKING,
            payload.evidence_type, payload.evidence_value, operator_name
        )

        all_reviewed = all(i.reviewed_quantity >= i.quantity for i in order.items.all())
        order.is_review_done = all_reviewed

        review_exceptions = [i for i in order.items.all() if i.reviewed_quantity < i.quantity]
        existing_reasons = []
        if order.exception_reason:
            existing_reasons = [p for p in order.exception_reason.split('；') if '复核' not in p]

        if review_exceptions:
            auto_exception = f'复核差异：{", ".join([i.product_name for i in review_exceptions])}'
            if payload.exception_reason:
                new_reason = f'{auto_exception}；{payload.exception_reason}'
            else:
                new_reason = auto_exception
            existing_reasons.append(new_reason)
        elif payload.exception_reason:
            existing_reasons.append(payload.exception_reason)

        order.exception_reason = '；'.join([r for r in existing_reasons if r])

        new_status = order.status
        new_stage = order.current_stage

        if all_reviewed and order.current_stage == ProcessStage.REVIEW_PACKING:
            old_stage_val = order.current_stage
            order.current_stage = ProcessStage.OUTBOUND_HANDOVER
            new_stage = order.current_stage

            _add_status_log(
                order, old_status, new_status,
                old_stage_val, new_stage,
                operator_name, user_role,
                f'复核完成，推进到出库交接环节'
            )

        _add_operation_log(
            order, ProcessStage.REVIEW_PACKING, '复核提交',
            operator_name, user_role,
            payload.remark or f'复核完成，共{order.items.count()}个SKU，异常：{order.exception_reason or "无"}'
        )

        order.save()

    return {'success': True, 'order': _serialize_order(order)}


@api.post('/orders/{order_id}/handover/submit', tags=['出库交接'])
def submit_handover(request, order_id: int, payload: HandoverSubmitIn):
    with transaction.atomic():
        order = OutboundOrder.objects.select_for_update().get(pk=order_id)

        user_role = _get_user_role(payload.operator)
        operator_name = _get_user_name(payload.operator)
        old_status = order.status
        old_stage = order.current_stage

        if order.status == OrderStatus.RETURNED:
            return {'success': False, 'message': '单据已退回，请先重新提交'}

        ok, msg = _check_permission(user_role, [Role.WAREHOUSE_KEEPER])
        if not ok:
            _add_operation_log(
                order, ProcessStage.OUTBOUND_HANDOVER, '权限拦截-出库交接',
                operator_name, user_role,
                f'尝试提交出库交接被拦截：{msg}'
            )
            order.save()
            return {'success': False, 'message': msg}

        ok, msg = _check_stage_order(order, ProcessStage.OUTBOUND_HANDOVER)
        if not ok:
            _add_operation_log(
                order, ProcessStage.OUTBOUND_HANDOVER, '环节拦截-出库交接',
                operator_name, user_role,
                f'尝试提交出库交接被拦截：{msg}'
            )
            order.save()
            return {'success': False, 'message': msg}

        _add_evidence(
            order, ProcessStage.OUTBOUND_HANDOVER,
            payload.evidence_type, payload.evidence_value, operator_name
        )

        order.is_handover_done = True

        if payload.exception_reason:
            if order.exception_reason:
                order.exception_reason = f'{order.exception_reason}；{payload.exception_reason}'
            else:
                order.exception_reason = payload.exception_reason

        new_status = order.status
        new_stage = order.current_stage

        _add_status_log(
            order, old_status, new_status,
            old_stage, new_stage,
            operator_name, user_role,
            f'出库交接完成'
        )

        _add_operation_log(
            order, ProcessStage.OUTBOUND_HANDOVER, '出库交接',
            operator_name, user_role,
            payload.remark or f'出库交接完成，异常：{order.exception_reason or "无"}'
        )

        order.save()

    return {'success': True, 'order': _serialize_order(order)}


@api.post('/orders/{order_id}/return', tags=['状态流转'])
def return_order(request, order_id: int, payload: ReturnOrderIn):
    with transaction.atomic():
        order = OutboundOrder.objects.select_for_update().get(pk=order_id)

        user_role = _get_user_role(payload.operator)
        operator_name = _get_user_name(payload.operator)
        old_status = order.status
        old_stage = order.current_stage

        if order.status == OrderStatus.RETURNED:
            return {'success': False, 'message': '单据已处于退回状态'}

        ok, msg = _check_permission(user_role, [Role.WAREHOUSE_SUPERVISOR, Role.OPERATION_MANAGER])
        if not ok:
            _add_operation_log(
                order, payload.current_stage, '权限拦截-退回',
                operator_name, user_role,
                f'尝试退回被拦截：{msg}'
            )
            order.save()
            return {'success': False, 'message': msg}

        if user_role == Role.WAREHOUSE_SUPERVISOR and payload.current_stage == ProcessStage.OUTBOUND_HANDOVER:
            msg = '仓储主管只能在拣货或复核环节退回，出库交接环节请联系运营经理'
            _add_operation_log(
                order, payload.current_stage, '环节权限拦截-退回',
                operator_name, user_role,
                f'尝试退回被拦截：{msg}'
            )
            order.save()
            return {'success': False, 'message': msg}

        order.status = OrderStatus.RETURNED
        order.return_reason = payload.return_reason
        order.return_operator = operator_name
        order.current_stage = payload.current_stage

        if payload.exception_reason:
            if order.exception_reason:
                order.exception_reason = f'{order.exception_reason}；{payload.exception_reason}'
            else:
                order.exception_reason = payload.exception_reason

        _add_evidence(
            order, payload.current_stage,
            payload.evidence_type, payload.evidence_value, operator_name
        )

        _add_status_log(
            order, old_status, OrderStatus.RETURNED,
            old_stage, payload.current_stage,
            operator_name, user_role,
            payload.return_reason
        )

        _add_operation_log(
            order, payload.current_stage, '退回',
            operator_name, user_role,
            f'退回原因：{payload.return_reason}'
        )

        order.save()

    return {'success': True, 'order': _serialize_order(order)}


@api.post('/orders/{order_id}/resubmit', tags=['状态流转'])
def resubmit_order(request, order_id: int, payload: ResubmitIn):
    with transaction.atomic():
        order = OutboundOrder.objects.select_for_update().get(pk=order_id)

        user_role = _get_user_role(payload.operator)
        operator_name = _get_user_name(payload.operator)
        old_status = order.status
        old_stage = order.current_stage

        if order.status != OrderStatus.RETURNED:
            return {'success': False, 'message': '只有已退回状态才能重新提交'}

        ok, msg = _check_permission(user_role, [Role.WAREHOUSE_KEEPER])
        if not ok:
            _add_operation_log(
                order, order.current_stage, '权限拦截-重新提交',
                operator_name, user_role,
                f'尝试重新提交被拦截：{msg}'
            )
            order.save()
            return {'success': False, 'message': msg}

        order.status = OrderStatus.RESUBMITTED
        order.return_reason = ''
        order.return_operator = ''

        if payload.exception_reason:
            order.exception_reason = payload.exception_reason
        elif '退回' in (order.exception_reason or ''):
            parts = [p for p in order.exception_reason.split('；') if '退回' not in p]
            order.exception_reason = '；'.join(parts)

        _add_evidence(
            order, order.current_stage,
            payload.evidence_type, payload.evidence_value, operator_name
        )

        _add_status_log(
            order, old_status, OrderStatus.RESUBMITTED,
            old_stage, old_stage,
            operator_name, user_role,
            payload.remark or '补正后重新提交'
        )

        _add_operation_log(
            order, order.current_stage, '重新提交',
            operator_name, user_role,
            payload.remark or '补正后重新提交'
        )

        order.save()

    return {'success': True, 'order': _serialize_order(order)}


@api.post('/orders/batch-return', tags=['批量操作'])
def batch_return(request, payload: BatchReturnIn):
    results = []

    user_role = _get_user_role(payload.operator)
    operator_name = _get_user_name(payload.operator)

    ok, msg = _check_permission(user_role, [Role.WAREHOUSE_SUPERVISOR, Role.OPERATION_MANAGER])
    if not ok:
        for order_id in payload.order_ids:
            try:
                order = OutboundOrder.objects.get(pk=order_id)
                _add_operation_log(
                    order, payload.current_stage, '权限拦截-批量退回',
                    operator_name, user_role,
                    f'尝试批量退回被拦截：{msg}'
                )
                results.append({'id': order_id, 'success': False, 'message': msg})
            except:
                results.append({'id': order_id, 'success': False, 'message': '单据不存在'})
        return {'success': False, 'message': msg, 'results': results}

    with transaction.atomic():
        for order_id in payload.order_ids:
            try:
                order = OutboundOrder.objects.select_for_update().get(pk=order_id)
                order_stage_display = order.get_current_stage_display()

                if order.status == OrderStatus.RETURNED:
                    _add_operation_log(
                        order, payload.current_stage, '状态拦截-批量退回',
                        operator_name, user_role,
                        f'尝试批量退回被拦截：单据已处于退回状态'
                    )
                    results.append({'id': order_id, 'success': False, 'message': '单据已处于退回状态'})
                    continue

                if user_role == Role.WAREHOUSE_SUPERVISOR and order.current_stage == ProcessStage.OUTBOUND_HANDOVER:
                    _add_operation_log(
                        order, payload.current_stage, '权限拦截-批量退回',
                        operator_name, user_role,
                        f'尝试批量退回被拦截：仓储主管只能在拣货或复核环节退回，出库交接环节请联系运营经理'
                    )
                    results.append({
                        'id': order_id,
                        'success': False,
                        'message': '仓储主管只能在拣货或复核环节退回，出库交接环节请联系运营经理'
                    })
                    continue

                old_status = order.status
                old_stage = order.current_stage

                order.status = OrderStatus.RETURNED
                order.return_reason = payload.return_reason
                order.return_operator = operator_name
                order.current_stage = payload.current_stage
                if payload.exception_reason:
                    if order.exception_reason:
                        order.exception_reason = order.exception_reason + '；' + payload.exception_reason
                    else:
                        order.exception_reason = payload.exception_reason

                if payload.evidence_value:
                    _add_evidence(
                        order, payload.current_stage,
                        payload.evidence_type, payload.evidence_value, operator_name
                    )

                _add_status_log(
                    order, old_status, OrderStatus.RETURNED,
                    old_stage, payload.current_stage,
                    operator_name, user_role,
                    payload.return_reason
                )

                _add_operation_log(
                    order, payload.current_stage, '批量退回',
                    operator_name, user_role,
                    f'批量退回：{payload.return_reason}'
                )

                order.save()
                results.append({'id': order_id, 'success': True})
            except Exception as e:
                results.append({'id': order_id, 'success': False, 'message': str(e)})

    success_count = sum(1 for r in results if r['success'])
    return {
        'success': success_count > 0,
        'message': f'成功退回 {success_count}/{len(results)} 张单据',
        'results': results
    }


@api.get('/status-log/{order_id}', response=List[StatusLogOut], tags=['审计轨迹'])
def get_status_logs(request, order_id: int):
    logs = StatusLog.objects.filter(order_id=order_id).order_by('-created_at')
    return [_serialize_status_log(l) for l in logs]


@api.get('/operation-log/{order_id}', response=List[OperationLogOut], tags=['操作记录'])
def get_operation_logs(request, order_id: int):
    logs = OperationLog.objects.filter(order_id=order_id).order_by('-created_at')
    return [_serialize_operation_log(l) for l in logs]
