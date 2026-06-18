from datetime import datetime, date, timedelta
from flask import Blueprint, request, jsonify, g
from sqlalchemy import or_, and_, func
from models import db, MeetingOrder, MeetingOrderLog, User
from routes.auth import token_required

orders_bp = Blueprint('orders', __name__)


def _add_log(order, action, action_label, from_status, to_status, remark=None,
             from_handler_role=None, to_handler_role=None,
             version_before=None, version_after=None,
             exception_reason=None, exception_type=None):
    log = MeetingOrderLog(
        meeting_order_id=order.id,
        action=action,
        action_label=action_label,
        from_status=from_status,
        to_status=to_status,
        from_handler_role=from_handler_role,
        to_handler_role=to_handler_role,
        handler_role=g.current_user.role,
        handler_id=g.current_user.id,
        handler_name=g.current_user.full_name,
        version_before=version_before,
        version_after=version_after,
        exception_reason=exception_reason,
        exception_type=exception_type,
        remark=remark
    )
    db.session.add(log)


def _detail_response(order):
    order.update_warning_level()
    data = order.to_dict(include_details=True)
    data['current_user_role'] = g.current_user.role
    data['_actions'] = _compute_available_actions(order, g.current_user)
    return data


def _generate_order_no():
    today = date.today().strftime('%Y%m%d')
    prefix = f'MT{today}'
    last = MeetingOrder.query.filter(
        MeetingOrder.order_no.like(f'{prefix}%')
    ).order_by(MeetingOrder.order_no.desc()).first()
    if last:
        try:
            seq = int(last.order_no[-3:]) + 1
        except ValueError:
            seq = 1
    else:
        seq = 1
    return f'{prefix}{seq:03d}'


def _check_concurrency(order, expected_version):
    if expected_version is not None and order.version != expected_version:
        return True
    return False


@orders_bp.route('', methods=['GET'])
@token_required()
def list_orders():
    user = g.current_user
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)
    keyword = request.args.get('keyword', '').strip()
    status = request.args.get('status', '').strip()
    exception_type = request.args.get('exception_type', '').strip()
    warning_level = request.args.get('warning_level', '').strip()
    handler_role = request.args.get('handler_role', '').strip()
    only_my = request.args.get('only_my', 'false').lower() == 'true'
    scope = request.args.get('scope', 'all').strip()

    query = MeetingOrder.query

    if keyword:
        query = query.filter(or_(
            MeetingOrder.order_no.contains(keyword),
            MeetingOrder.title.contains(keyword),
            MeetingOrder.host_department.contains(keyword),
            MeetingOrder.host_contact.contains(keyword),
        ))
    if status:
        query = query.filter(MeetingOrder.status == status)
    if exception_type:
        query = query.filter(MeetingOrder.exception_type == exception_type)
    if handler_role:
        query = query.filter(MeetingOrder.current_handler_role == handler_role)

    if only_my or scope == 'todo':
        if user.role == 'meeting_registrar':
            query = query.filter(and_(
                MeetingOrder.current_handler_role == 'meeting_registrar',
                MeetingOrder.status == 'exception_return'
            ))
        elif user.role == 'meeting_auditor':
            query = query.filter(
                MeetingOrder.current_handler_role == 'meeting_auditor'
            )
        elif user.role == 'group_reviewer':
            query = query.filter(
                MeetingOrder.current_handler_role == 'group_reviewer'
            )

    orders = query.order_by(
        MeetingOrder.warning_level.desc(),
        MeetingOrder.deadline.asc().nullslast(),
        MeetingOrder.created_at.desc()
    ).all()

    if warning_level:
        orders = [o for o in orders if (o.warning_level == warning_level)]

    total = len(orders)
    start = (page - 1) * per_page
    end = start + per_page
    paged = orders[start:end]

    for o in orders:
        o.update_warning_level()

    return jsonify({
        'total': total,
        'page': page,
        'per_page': per_page,
        'items': [o.to_dict(include_details=False) for o in paged]
    })


@orders_bp.route('/<int:order_id>', methods=['GET'])
@token_required()
def get_order(order_id):
    order = MeetingOrder.query.get_or_404(order_id)
    return jsonify(_detail_response(order))


def _compute_available_actions(order, user):
    actions = []
    if order.status == 'signed_completed':
        return actions
    if user.role == 'meeting_registrar':
        if order.status == 'exception_return' and order.current_handler_role == 'meeting_registrar':
            actions.append({'key': 'correct', 'label': '补正提交', 'color': 'primary'})
        if order.created_by == user.id and order.status in ('pending_sign',) and order.current_handler_role == 'meeting_registrar':
            actions.append({'key': 'edit_draft', 'label': '编辑', 'color': 'default'})
    elif user.role == 'meeting_auditor':
        if order.current_handler_role == 'meeting_auditor':
            if order.status == 'pending_sign':
                actions.append({'key': 'sign_off', 'label': '签收办理', 'color': 'primary'})
                actions.append({'key': 'return_for_correction', 'label': '退回补正', 'color': 'danger'})
            elif order.status == 'exception_return':
                actions.append({'key': 'sign_off', 'label': '重新办理', 'color': 'primary'})
                actions.append({'key': 'return_for_correction', 'label': '退回前厅', 'color': 'danger'})
    elif user.role == 'group_reviewer':
        if order.current_handler_role == 'group_reviewer':
            if order.status == 'pending_sign':
                actions.append({'key': 'review', 'label': '复核', 'color': 'primary'})
                actions.append({'key': 'archive', 'label': '复核并归档', 'color': 'success'})
                actions.append({'key': 'return_for_correction', 'label': '退回办理', 'color': 'danger'})
            elif order.status == 'exception_return':
                actions.append({'key': 'review', 'label': '重新复核', 'color': 'primary'})
                actions.append({'key': 'return_for_correction', 'label': '退回办理', 'color': 'danger'})
    return actions


@orders_bp.route('', methods=['POST'])
@token_required(allowed_roles=['meeting_registrar'])
def create_order():
    user = g.current_user
    data = request.get_json() or {}

    required_fields = ['title', 'meeting_date', 'start_time', 'end_time', 'venue']
    missing = [f for f in required_fields if not data.get(f)]
    if missing:
        return jsonify({'error': 'Bad Request', 'message': f'缺少必填字段: {", ".join(missing)}'}), 400

    order = MeetingOrder(
        order_no=_generate_order_no(),
        title=data.get('title'),
        meeting_type=data.get('meeting_type'),
        host_department=data.get('host_department'),
        host_contact=data.get('host_contact'),
        host_phone=data.get('host_phone'),
        meeting_date=datetime.strptime(data['meeting_date'], '%Y-%m-%d').date() if data.get('meeting_date') else None,
        start_time=data.get('start_time'),
        end_time=data.get('end_time'),
        venue=data.get('venue'),
        expected_attendees=data.get('expected_attendees'),
        layout_requirement=data.get('layout_requirement'),
        equipment=data.get('equipment'),
        catering=data.get('catering'),
        budget_amount=float(data.get('budget_amount') or 0),
        actual_amount=float(data.get('actual_amount') or 0),
        invoice_info=data.get('invoice_info'),
        settlement_status=data.get('settlement_status', '未结算'),
        status='pending_sign',
        current_handler_role='meeting_auditor',
        exception_reason=None,
        exception_type=None,
        deadline=datetime.utcnow() + timedelta(days=3),
        created_by=user.id,
        assigned_to=data.get('assigned_to'),
        version=1,
    )
    db.session.add(order)
    db.session.flush()

    _add_log(
        order, 'create', '创建会议订单',
        None, 'pending_sign',
        '前厅接待创建会议订单，提交客房主管签收办理',
        from_handler_role=None, to_handler_role='meeting_auditor',
        version_before=None, version_after=1,
        exception_reason=None, exception_type=None
    )
    db.session.commit()
    return jsonify(_detail_response(order)), 201


@orders_bp.route('/<int:order_id>', methods=['PUT'])
@token_required()
def update_order(order_id):
    order = MeetingOrder.query.get_or_404(order_id)
    user = g.current_user
    data = request.get_json() or {}
    expected_version = data.pop('_version', None)
    if _check_concurrency(order, expected_version):
        return jsonify({
            'error': 'ConcurrencyConflict',
            'message': '检测到并发冲突：该订单已被其他用户更新，请刷新后重试。',
            'current_version': order.version,
            'your_version': expected_version
        }), 409

    allowed_edit = False
    if user.role == 'meeting_registrar':
        if order.created_by == user.id and (
            order.status == 'exception_return' and order.current_handler_role == 'meeting_registrar'
        ):
            allowed_edit = True
        if order.status == 'pending_sign' and order.current_handler_role == 'meeting_registrar' and order.created_by == user.id:
            allowed_edit = True
    elif user.role == 'meeting_auditor':
        if order.current_handler_role == 'meeting_auditor':
            allowed_edit = True

    if not allowed_edit:
        return jsonify({'error': 'Forbidden', 'message': '您无权修改此订单'}), 403

    for field in ['title', 'meeting_type', 'host_department', 'host_contact', 'host_phone',
                  'start_time', 'end_time', 'venue', 'expected_attendees',
                  'layout_requirement', 'equipment', 'catering',
                  'budget_amount', 'actual_amount', 'invoice_info', 'settlement_status']:
        if field in data:
            if field in ('budget_amount', 'actual_amount'):
                setattr(order, field, float(data[field] or 0))
            else:
                setattr(order, field, data[field])
    if 'meeting_date' in data and data['meeting_date']:
        order.meeting_date = datetime.strptime(data['meeting_date'], '%Y-%m-%d').date()
    if 'assigned_to' in data:
        order.assigned_to = data['assigned_to']
    if 'deadline' in data and data['deadline']:
        order.deadline = datetime.fromisoformat(data['deadline'].replace('Z', '+00:00'))

    old_version = order.version or 1
    order.version = old_version + 1
    order.updated_at = datetime.utcnow()
    _add_log(
        order, 'update', '修改订单信息',
        order.status, order.status,
        '用户修改了订单字段信息',
        from_handler_role=order.current_handler_role, to_handler_role=order.current_handler_role,
        version_before=old_version, version_after=order.version,
        exception_reason=order.exception_reason, exception_type=order.exception_type
    )
    db.session.commit()
    return jsonify(_detail_response(order))


@orders_bp.route('/<int:order_id>/correct', methods=['POST'])
@token_required(allowed_roles=['meeting_registrar'])
def correct_order(order_id):
    order = MeetingOrder.query.get_or_404(order_id)
    user = g.current_user
    data = request.get_json() or {}
    expected_version = data.pop('_version', None)
    if _check_concurrency(order, expected_version):
        return jsonify({
            'error': 'ConcurrencyConflict',
            'message': '检测到并发冲突：该订单已被其他用户更新，请刷新后重试。',
            'current_version': order.version,
            'your_version': expected_version
        }), 409

    if order.status != 'exception_return' or order.current_handler_role != 'meeting_registrar':
        return jsonify({'error': 'Bad Request', 'message': '当前订单不处于前厅接待补正状态'}), 400

    for field in ['title', 'meeting_type', 'host_department', 'host_contact', 'host_phone',
                  'start_time', 'end_time', 'venue', 'expected_attendees',
                  'layout_requirement', 'equipment', 'catering',
                  'budget_amount', 'actual_amount', 'invoice_info', 'settlement_status']:
        if field in data:
            if field in ('budget_amount', 'actual_amount'):
                setattr(order, field, float(data[field] or 0))
            else:
                setattr(order, field, data[field])
    if 'meeting_date' in data and data['meeting_date']:
        order.meeting_date = datetime.strptime(data['meeting_date'], '%Y-%m-%d').date()

    from_status = order.status
    from_role = order.current_handler_role
    old_exception_reason = order.exception_reason
    old_exception_type = order.exception_type
    old_version = order.version or 1
    order.status = 'pending_sign'
    order.current_handler_role = 'meeting_auditor'
    order.exception_reason = None
    order.exception_type = None
    order.version = old_version + 1
    order.updated_at = datetime.utcnow()

    remark = data.get('remark') or '前厅接待补正完成，重新提交客房主管签收办理'
    _add_log(
        order, 'correct', '前厅接待补正提交',
        from_status, 'pending_sign', remark,
        from_handler_role=from_role, to_handler_role='meeting_auditor',
        version_before=old_version, version_after=order.version,
        exception_reason=old_exception_reason, exception_type=old_exception_type
    )
    db.session.commit()
    return jsonify(_detail_response(order))


@orders_bp.route('/<int:order_id>/sign_off', methods=['POST'])
@token_required(allowed_roles=['meeting_auditor'])
def sign_off_order(order_id):
    order = MeetingOrder.query.get_or_404(order_id)
    user = g.current_user
    data = request.get_json() or {}
    expected_version = data.pop('_version', None)
    if _check_concurrency(order, expected_version):
        return jsonify({
            'error': 'ConcurrencyConflict',
            'message': '检测到并发冲突：该订单已被其他客房主管更新，请刷新后重试。',
            'current_version': order.version,
            'your_version': expected_version
        }), 409

    if order.current_handler_role != 'meeting_auditor':
        return jsonify({'error': 'Bad Request', 'message': '当前订单不在客房主管办理环节'}), 400

    for field in ['layout_requirement', 'equipment', 'catering',
                  'budget_amount', 'actual_amount', 'invoice_info', 'settlement_status',
                  'venue', 'start_time', 'end_time', 'expected_attendees']:
        if field in data:
            if field in ('budget_amount', 'actual_amount'):
                setattr(order, field, float(data[field] or 0))
            else:
                setattr(order, field, data[field])

    from_status = order.status
    from_role = order.current_handler_role
    old_exception_reason = order.exception_reason
    old_exception_type = order.exception_type
    old_version = order.version or 1
    order.status = 'pending_sign'
    order.current_handler_role = 'group_reviewer'
    order.exception_reason = None
    order.exception_type = None
    order.assigned_to = None
    order.version = old_version + 1
    order.updated_at = datetime.utcnow()

    remark = data.get('remark') or '客房主管签收办理完成（场地布置+费用确认），提交值班经理复核归档'
    _add_log(
        order, 'sign_off', '客房主管签收办理',
        from_status, 'pending_sign', remark,
        from_handler_role=from_role, to_handler_role='group_reviewer',
        version_before=old_version, version_after=order.version,
        exception_reason=old_exception_reason, exception_type=old_exception_type
    )
    db.session.commit()
    return jsonify(_detail_response(order))


@orders_bp.route('/<int:order_id>/review', methods=['POST'])
@token_required(allowed_roles=['group_reviewer'])
def review_order(order_id):
    order = MeetingOrder.query.get_or_404(order_id)
    user = g.current_user
    data = request.get_json() or {}
    expected_version = data.pop('_version', None)
    if _check_concurrency(order, expected_version):
        return jsonify({
            'error': 'ConcurrencyConflict',
            'message': '检测到并发冲突：该订单已被其他值班经理更新，请刷新后重试。',
            'current_version': order.version,
            'your_version': expected_version
        }), 409

    if order.current_handler_role != 'group_reviewer':
        return jsonify({'error': 'Bad Request', 'message': '当前订单不在集团复核环节'}), 400

    remark = data.get('remark') or '值班经理复核通过（未归档）'
    from_status = order.status
    old_version = order.version or 1
    order.version = old_version + 1
    order.updated_at = datetime.utcnow()
    _add_log(
        order, 'review', '值班经理复核',
        from_status, from_status, remark,
        from_handler_role=order.current_handler_role, to_handler_role=order.current_handler_role,
        version_before=old_version, version_after=order.version,
        exception_reason=order.exception_reason, exception_type=order.exception_type
    )
    db.session.commit()
    return jsonify(_detail_response(order))


@orders_bp.route('/<int:order_id>/archive', methods=['POST'])
@token_required(allowed_roles=['group_reviewer'])
def archive_order(order_id):
    order = MeetingOrder.query.get_or_404(order_id)
    user = g.current_user
    data = request.get_json() or {}
    expected_version = data.pop('_version', None)
    if _check_concurrency(order, expected_version):
        return jsonify({
            'error': 'ConcurrencyConflict',
            'message': '检测到并发冲突：该订单已被其他值班经理更新，请刷新后重试。',
            'current_version': order.version,
            'your_version': expected_version
        }), 409

    if order.current_handler_role != 'group_reviewer' or order.status != 'pending_sign':
        return jsonify({'error': 'Bad Request', 'message': '当前订单无法完成签收归档'}), 400

    from_status = order.status
    from_role = order.current_handler_role
    old_exception_reason = order.exception_reason
    old_exception_type = order.exception_type
    old_version = order.version or 1
    order.status = 'signed_completed'
    order.current_handler_role = 'group_reviewer'
    order.exception_reason = None
    order.exception_type = None
    order.version = old_version + 1
    order.updated_at = datetime.utcnow()

    remark = data.get('remark') or '值班经理完成复核，签收完成归档'
    _add_log(
        order, 'archive', '集团归档完成',
        from_status, 'signed_completed', remark,
        from_handler_role=from_role, to_handler_role='group_reviewer',
        version_before=old_version, version_after=order.version,
        exception_reason=old_exception_reason, exception_type=old_exception_type
    )
    db.session.commit()
    return jsonify(_detail_response(order))


@orders_bp.route('/<int:order_id>/return_for_correction', methods=['POST'])
@token_required()
def return_for_correction(order_id):
    order = MeetingOrder.query.get_or_404(order_id)
    user = g.current_user
    data = request.get_json() or {}
    expected_version = data.pop('_version', None)
    if _check_concurrency(order, expected_version):
        return jsonify({
            'error': 'ConcurrencyConflict',
            'message': '检测到并发冲突：该订单已被其他用户更新，请刷新后重试。',
            'current_version': order.version,
            'your_version': expected_version
        }), 409

    reason = data.get('reason') or '未填写具体原因'
    reason_type = data.get('exception_type') or 'returned'
    from_status = order.status
    from_role = order.current_handler_role
    old_version = order.version or 1

    if user.role == 'meeting_auditor':
        if order.current_handler_role != 'meeting_auditor':
            return jsonify({'error': 'Bad Request', 'message': '当前订单不在客房主管办理环节'}), 400
        order.current_handler_role = 'meeting_registrar'
        order.exception_type = reason_type if reason_type in ('missing_material', 'returned') else 'missing_material'
        handler_label = '客房主管退回前厅接待补正'
        to_role = 'meeting_registrar'
    elif user.role == 'group_reviewer':
        if order.current_handler_role != 'group_reviewer':
            return jsonify({'error': 'Bad Request', 'message': '当前订单不在集团复核环节'}), 400
        back_to = data.get('back_to_role') or 'meeting_auditor'
        order.current_handler_role = back_to
        order.exception_type = reason_type
        handler_label = '值班经理退回至' + ('客房主管重新办理' if back_to == 'meeting_auditor' else '前厅接待补正')
        to_role = back_to
    else:
        return jsonify({'error': 'Forbidden', 'message': '您无权退回此订单'}), 403

    order.status = 'exception_return'
    order.exception_reason = reason
    order.version = old_version + 1
    order.updated_at = datetime.utcnow()

    remark = f'{handler_label}，原因：{reason}'
    _add_log(
        order, 'return_for_correction', handler_label,
        from_status, 'exception_return', remark,
        from_handler_role=from_role, to_handler_role=to_role,
        version_before=old_version, version_after=order.version,
        exception_reason=reason, exception_type=order.exception_type
    )
    db.session.commit()
    return jsonify(_detail_response(order))


@orders_bp.route('/batch', methods=['POST'])
@token_required()
def batch_action():
    user = g.current_user
    data = request.get_json() or {}
    ids = data.get('ids') or []
    action = data.get('action') or ''
    remark = data.get('remark') or ''
    if not ids or not action:
        return jsonify({'error': 'Bad Request', 'message': '缺少参数 ids 或 action'}), 400

    allowed_actions_by_role = {
        'meeting_registrar': ['set_deadline', 'correct'],
        'meeting_auditor': ['sign_off', 'return_for_correction', 'set_deadline'],
        'group_reviewer': ['archive', 'review', 'return_for_correction', 'set_deadline'],
    }
    if action not in allowed_actions_by_role.get(user.role, []):
        return jsonify({'error': 'Forbidden', 'message': '您无权执行此批量操作'}), 403

    results = []
    success_count = 0
    failed_count = 0

    for oid in ids:
        try:
            order = MeetingOrder.query.get(oid)
            if not order:
                results.append({'id': oid, 'success': False, 'message': '订单不存在'})
                failed_count += 1
                continue

            if action == 'sign_off' and user.role == 'meeting_auditor':
                if order.current_handler_role != 'meeting_auditor':
                    raise Exception('非客房主管办理环节')
                from_status = order.status
                from_role = order.current_handler_role
                old_exception_reason = order.exception_reason
                old_exception_type = order.exception_type
                old_version = order.version or 1
                order.status = 'pending_sign'
                order.current_handler_role = 'group_reviewer'
                order.exception_reason = None
                order.exception_type = None
                order.version = old_version + 1
                order.updated_at = datetime.utcnow()
                _add_log(
                    order, 'sign_off', '客房主管批量签收办理',
                    from_status, 'pending_sign', remark or '批量办理',
                    from_handler_role=from_role, to_handler_role='group_reviewer',
                    version_before=old_version, version_after=order.version,
                    exception_reason=old_exception_reason, exception_type=old_exception_type
                )
                success_count += 1

            elif action == 'archive' and user.role == 'group_reviewer':
                if order.current_handler_role != 'group_reviewer' or order.status != 'pending_sign':
                    raise Exception('非集团复核归档环节')
                from_status = order.status
                from_role = order.current_handler_role
                old_exception_reason = order.exception_reason
                old_exception_type = order.exception_type
                old_version = order.version or 1
                order.status = 'signed_completed'
                order.current_handler_role = 'group_reviewer'
                order.exception_reason = None
                order.exception_type = None
                order.version = old_version + 1
                order.updated_at = datetime.utcnow()
                _add_log(
                    order, 'archive', '集团批量归档完成',
                    from_status, 'signed_completed', remark or '批量归档',
                    from_handler_role=from_role, to_handler_role='group_reviewer',
                    version_before=old_version, version_after=order.version,
                    exception_reason=old_exception_reason, exception_type=old_exception_type
                )
                success_count += 1

            elif action == 'review' and user.role == 'group_reviewer':
                if order.current_handler_role != 'group_reviewer':
                    raise Exception('非集团复核环节')
                from_status = order.status
                old_version = order.version or 1
                order.version = old_version + 1
                order.updated_at = datetime.utcnow()
                _add_log(
                    order, 'review', '值班经理批量复核',
                    from_status, from_status, remark or '批量复核',
                    from_handler_role=order.current_handler_role, to_handler_role=order.current_handler_role,
                    version_before=old_version, version_after=order.version,
                    exception_reason=order.exception_reason, exception_type=order.exception_type
                )
                success_count += 1

            elif action == 'return_for_correction':
                reason = data.get('reason') or '批量退回'
                reason_type = data.get('exception_type') or 'returned'
                from_status = order.status
                from_role = order.current_handler_role
                old_version = order.version or 1

                if user.role == 'meeting_auditor':
                    if order.current_handler_role != 'meeting_auditor':
                        raise Exception('非客房主管办理环节')
                    order.current_handler_role = 'meeting_registrar'
                    order.exception_type = reason_type if reason_type in ('missing_material', 'returned') else 'missing_material'
                    handler_label = '客房主管批量退回前厅补正'
                    to_role = 'meeting_registrar'
                elif user.role == 'group_reviewer':
                    if order.current_handler_role != 'group_reviewer':
                        raise Exception('非集团复核环节')
                    back_to = data.get('back_to_role') or 'meeting_auditor'
                    order.current_handler_role = back_to
                    order.exception_type = reason_type
                    handler_label = '值班经理批量退回至' + ('客房主管' if back_to == 'meeting_auditor' else '前厅接待')
                    to_role = back_to
                else:
                    raise Exception('您无权退回')

                order.status = 'exception_return'
                order.exception_reason = reason
                order.version = old_version + 1
                order.updated_at = datetime.utcnow()
                _add_log(
                    order, 'return_for_correction', handler_label,
                    from_status, 'exception_return', f'{handler_label}，原因：{reason}',
                    from_handler_role=from_role, to_handler_role=to_role,
                    version_before=old_version, version_after=order.version,
                    exception_reason=reason, exception_type=order.exception_type
                )
                success_count += 1

            elif action == 'correct' and user.role == 'meeting_registrar':
                if order.status != 'exception_return' or order.current_handler_role != 'meeting_registrar':
                    raise Exception('非前厅接待补正状态')
                from_status = order.status
                from_role = order.current_handler_role
                old_exception_reason = order.exception_reason
                old_exception_type = order.exception_type
                old_version = order.version or 1
                order.status = 'pending_sign'
                order.current_handler_role = 'meeting_auditor'
                order.exception_reason = None
                order.exception_type = None
                order.version = old_version + 1
                order.updated_at = datetime.utcnow()
                _add_log(
                    order, 'correct', '前厅接待批量补正提交',
                    from_status, 'pending_sign', remark or '批量补正',
                    from_handler_role=from_role, to_handler_role='meeting_auditor',
                    version_before=old_version, version_after=order.version,
                    exception_reason=old_exception_reason, exception_type=old_exception_type
                )
                success_count += 1

            elif action == 'set_deadline':
                dl = data.get('deadline')
                if dl:
                    order.deadline = datetime.fromisoformat(dl.replace('Z', '+00:00'))
                    old_version = order.version or 1
                    order.version = old_version + 1
                    order.updated_at = datetime.utcnow()
                    _add_log(
                        order, 'set_deadline', '设置截止时间',
                        order.status, order.status, remark or f'设置截止时间：{dl}',
                        from_handler_role=order.current_handler_role, to_handler_role=order.current_handler_role,
                        version_before=old_version, version_after=order.version,
                        exception_reason=order.exception_reason, exception_type=order.exception_type
                    )
                    success_count += 1
                else:
                    raise Exception('缺少 deadline')
            else:
                raise Exception('不支持的批量动作')

            results.append({'id': oid, 'success': True})
        except Exception as e:
            failed_count += 1
            results.append({'id': oid, 'success': False, 'message': str(e)})

    db.session.commit()
    return jsonify({
        'total': len(ids),
        'success': success_count,
        'failed': failed_count,
        'details': results
    })
