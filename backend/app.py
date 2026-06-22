from models import create_app, db, User, GuestOrder, AuditTrail, AbnormalAppeal, BatchResult
from datetime import datetime, timedelta
from flask import request, jsonify, session
from functools import wraps
import json
import uuid

app = create_app()

ROLES = {
    'registrar': '住客登记员',
    'auditor': '住客审核主管',
    'reviewer': '酒店集团复核负责人'
}

ROLE_HANDLERS = {
    '住客登记员': 'registrar',
    '住客审核主管': 'auditor',
    '酒店集团复核负责人': 'reviewer'
}

ORDER_STATUSES = ['待确认', '异常', '已复查']
APPEAL_STATUSES = ['待受理', '已受理', '驳回补正', '申诉通过']

HANDLER_BY_ROLE = {
    'registrar': ['住客登记员'],
    'auditor': ['住客审核主管', '住客登记员'],
    'reviewer': ['住客审核主管', '酒店集团复核负责人', '住客登记员']
}


def can_view_order(role, order):
    if role == 'reviewer':
        return True
    handlers = HANDLER_BY_ROLE.get(role, [])
    if order.current_handler in handlers:
        return True
    if order.status == '已复查' and role in ['auditor', 'reviewer']:
        return True
    return False


def apply_role_order_filter(role, query):
    if role == 'reviewer':
        return query
    handlers = HANDLER_BY_ROLE.get(role, [])
    return query.filter(GuestOrder.current_handler.in_(handlers))


def apply_role_appeal_filter(role, query):
    if role == 'reviewer':
        return query
    if role == 'auditor':
        return query.filter(
            (AbnormalAppeal.submitter_role == '住客登记员') |
            (AbnormalAppeal.submitter_role == '住客审核主管')
        )
    if role == 'registrar':
        return query.filter(AbnormalAppeal.submitter_role == '住客登记员')
    return query


def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get('Authorization', '')
        if not auth_header.startswith('Bearer '):
            return jsonify({'code': 401, 'message': '未登录'}), 401
        user_id = auth_header[7:]
        try:
            user_id = int(user_id)
        except ValueError:
            return jsonify({'code': 401, 'message': '登录无效'}), 401
        user = db.session.get(User, user_id)
        if not user:
            return jsonify({'code': 401, 'message': '用户不存在'}), 401
        request.current_user = user
        return f(*args, **kwargs)
    return decorated


def role_required(*allowed_roles):
    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            if not hasattr(request, 'current_user'):
                return jsonify({'code': 401, 'message': '未登录'}), 401
            if request.current_user.role not in allowed_roles:
                return jsonify({'code': 403, 'message': '权限不足'}), 403
            return f(*args, **kwargs)
        return decorated
    return decorator


def add_audit_trail(order_id, user, action, from_status=None, to_status=None, remark=None, evidence=None):
    trail = AuditTrail(
        order_id=order_id,
        operator=user.display_name,
        operator_role=ROLES.get(user.role, user.role),
        action=action,
        from_status=from_status,
        to_status=to_status,
        remark=remark,
        evidence=evidence
    )
    db.session.add(trail)


def serialize_order(order, with_details=False):
    data = {
        'id': order.id,
        'order_no': order.order_no,
        'guest_name': order.guest_name,
        'id_card': order.id_card,
        'phone': order.phone,
        'room_no': order.room_no,
        'room_type': order.room_type,
        'check_in_date': order.check_in_date.isoformat() if order.check_in_date else None,
        'check_out_date': order.check_out_date.isoformat() if order.check_out_date else None,
        'planned_check_in': order.planned_check_in.isoformat() if order.planned_check_in else None,
        'planned_check_out': order.planned_check_out.isoformat() if order.planned_check_out else None,
        'total_amount': order.total_amount,
        'paid_amount': order.paid_amount,
        'status': order.status,
        'current_handler': order.current_handler,
        'version': order.version,
        'audit_remark': order.audit_remark,
        'booking_confirmed': order.booking_confirmed,
        'check_in_registered': order.check_in_registered,
        'check_out_settled': order.check_out_settled,
        'booking_evidence': json.loads(order.booking_evidence) if order.booking_evidence else [],
        'check_in_evidence': json.loads(order.check_in_evidence) if order.check_in_evidence else [],
        'check_out_evidence': json.loads(order.check_out_evidence) if order.check_out_evidence else [],
        'abnormal_reason': order.abnormal_reason,
        'overdue_days': order.overdue_days,
        'created_by': order.created_by,
        'created_at': order.created_at.isoformat(),
        'updated_at': order.updated_at.isoformat()
    }
    if with_details:
        data['audit_trails'] = [{
            'id': t.id,
            'operator': t.operator,
            'operator_role': t.operator_role,
            'action': t.action,
            'from_status': t.from_status,
            'to_status': t.to_status,
            'remark': t.remark,
            'evidence': json.loads(t.evidence) if t.evidence else [],
            'created_at': t.created_at.isoformat()
        } for t in order.audit_trails]
        data['appeals'] = [{
            'id': a.id,
            'appeal_no': a.appeal_no,
            'submitter': a.submitter,
            'submitter_role': a.submitter_role,
            'appeal_reason': a.appeal_reason,
            'appeal_status': a.appeal_status,
            'acceptor': a.acceptor,
            'reject_reason': a.reject_reason,
            'resubmit_count': a.resubmit_count,
            'evidence': json.loads(a.evidence) if a.evidence else [],
            'created_at': a.created_at.isoformat(),
            'updated_at': a.updated_at.isoformat()
        } for a in order.appeals]
    return data


def serialize_user(user):
    return {
        'id': user.id,
        'username': user.username,
        'display_name': user.display_name,
        'role': user.role,
        'role_name': ROLES.get(user.role, user.role),
        'department': user.department
    }


@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({'code': 200, 'message': 'ok', 'data': {'service': 'hotel-group-order-system', 'port': 8002}})


@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    username = data.get('username', '').strip()
    password = data.get('password', '').strip()
    if not username or not password:
        return jsonify({'code': 400, 'message': '请输入用户名和密码'}), 400
    user = User.query.filter_by(username=username, password=password).first()
    if not user:
        return jsonify({'code': 401, 'message': '用户名或密码错误'}), 401
    return jsonify({'code': 200, 'message': '登录成功', 'data': {'token': str(user.id), 'user': serialize_user(user)}})


@app.route('/api/auth/me', methods=['GET'])
@login_required
def get_current_user():
    return jsonify({'code': 200, 'data': serialize_user(request.current_user)})


@app.route('/api/orders', methods=['GET'])
@login_required
def list_orders():
    user = request.current_user
    role = user.role
    status = request.args.get('status', '')
    keyword = request.args.get('keyword', '').strip()
    handler = request.args.get('handler', '')

    query = GuestOrder.query
    query = apply_role_order_filter(role, query)

    if status and status in ORDER_STATUSES:
        query = query.filter_by(status=status)

    if keyword:
        query = query.filter(
            (GuestOrder.order_no.like(f'%{keyword}%')) |
            (GuestOrder.guest_name.like(f'%{keyword}%')) |
            (GuestOrder.room_no.like(f'%{keyword}%'))
        )

    if handler:
        allowed_handlers = HANDLER_BY_ROLE.get(role, [])
        if handler in allowed_handlers:
            query = query.filter_by(current_handler=handler)

    orders = query.order_by(GuestOrder.created_at.desc()).all()
    return jsonify({'code': 200, 'data': [serialize_order(o) for o in orders]})


@app.route('/api/orders/<int:order_id>', methods=['GET'])
@login_required
def get_order(order_id):
    order = db.session.get(GuestOrder, order_id)
    if not order:
        return jsonify({'code': 404, 'message': '订单不存在'}), 404
    if not can_view_order(request.current_user.role, order):
        return jsonify({'code': 403, 'message': '无权限查看此订单'}), 403
    return jsonify({'code': 200, 'data': serialize_order(order, with_details=True)})


@app.route('/api/orders', methods=['POST'])
@login_required
@role_required('registrar')
def create_order():
    user = request.current_user
    data = request.get_json() or {}
    now = datetime.utcnow()
    order_no = 'HO' + now.strftime('%Y%m%d%H%M%S') + str(uuid.uuid4().hex[:4]).upper()

    order = GuestOrder(
        order_no=order_no,
        guest_name=data.get('guest_name', ''),
        id_card=data.get('id_card', ''),
        phone=data.get('phone', ''),
        room_no=data.get('room_no', ''),
        room_type=data.get('room_type', ''),
        planned_check_in=datetime.fromisoformat(data['planned_check_in']) if data.get('planned_check_in') else None,
        planned_check_out=datetime.fromisoformat(data['planned_check_out']) if data.get('planned_check_out') else None,
        total_amount=float(data.get('total_amount', 0) or 0),
        paid_amount=float(data.get('paid_amount', 0) or 0),
        status='待确认',
        current_handler='住客登记员',
        version=1,
        audit_remark='订单创建',
        created_by=user.display_name
    )
    db.session.add(order)
    db.session.flush()
    add_audit_trail(order.id, user, '创建订单', None, '待确认', '前厅接待发起住客订单')
    db.session.commit()
    return jsonify({'code': 200, 'message': '创建成功', 'data': serialize_order(order)})


@app.route('/api/orders/<int:order_id>/confirm-booking', methods=['POST'])
@login_required
@role_required('registrar')
def confirm_booking(order_id):
    user = request.current_user
    order = db.session.get(GuestOrder, order_id)
    if not order:
        return jsonify({'code': 404, 'message': '订单不存在'}), 404
    data = request.get_json() or {}
    evidence = data.get('evidence', [])

    if order.booking_confirmed:
        return jsonify({'code': 400, 'message': '预订已确认，无需重复操作'}), 400
    if order.current_handler and order.current_handler != '住客登记员':
        return jsonify({'code': 403, 'message': f'当前订单由{order.current_handler}处理，住客登记员无权操作'}), 403

    order.booking_confirmed = True
    order.booking_evidence = json.dumps(evidence, ensure_ascii=False)
    order.version += 1
    order.audit_remark = '预订确认完成'
    add_audit_trail(order.id, user, '预订确认', None, None, '前厅接待完成预订确认', json.dumps(evidence, ensure_ascii=False))
    db.session.commit()
    return jsonify({'code': 200, 'message': '预订确认成功', 'data': serialize_order(order, with_details=True)})


@app.route('/api/orders/<int:order_id>/register-checkin', methods=['POST'])
@login_required
@role_required('registrar')
def register_checkin(order_id):
    user = request.current_user
    order = db.session.get(GuestOrder, order_id)
    if not order:
        return jsonify({'code': 404, 'message': '订单不存在'}), 404
    data = request.get_json() or {}
    evidence = data.get('evidence', [])
    check_in_date = data.get('check_in_date')
    room_no = data.get('room_no')

    if not order.booking_confirmed:
        return jsonify({'code': 400, 'message': '请先完成预订确认'}), 400
    if order.check_in_registered:
        return jsonify({'code': 400, 'message': '入住已登记，无需重复操作'}), 400
    if order.current_handler and order.current_handler != '住客登记员':
        return jsonify({'code': 403, 'message': f'当前订单由{order.current_handler}处理，住客登记员无权操作'}), 403

    order.check_in_registered = True
    order.check_in_date = datetime.fromisoformat(check_in_date) if check_in_date else datetime.utcnow()
    if room_no:
        order.room_no = room_no
    order.check_in_evidence = json.dumps(evidence, ensure_ascii=False)
    order.version += 1
    order.audit_remark = '入住登记完成'
    add_audit_trail(order.id, user, '入住登记', None, None, '前厅接待完成入住登记', json.dumps(evidence, ensure_ascii=False))
    db.session.commit()
    return jsonify({'code': 200, 'message': '入住登记成功', 'data': serialize_order(order, with_details=True)})


@app.route('/api/orders/<int:order_id>/settle-checkout', methods=['POST'])
@login_required
@role_required('registrar')
def settle_checkout(order_id):
    user = request.current_user
    order = db.session.get(GuestOrder, order_id)
    if not order:
        return jsonify({'code': 404, 'message': '订单不存在'}), 404
    data = request.get_json() or {}
    evidence = data.get('evidence', [])
    check_out_date = data.get('check_out_date')
    paid_amount = data.get('paid_amount')

    if not order.check_in_registered:
        return jsonify({'code': 400, 'message': '请先完成入住登记'}), 400
    if order.check_out_settled:
        return jsonify({'code': 400, 'message': '退房已结算，无需重复操作'}), 400
    if order.current_handler and order.current_handler != '住客登记员':
        return jsonify({'code': 403, 'message': f'当前订单由{order.current_handler}处理，住客登记员无权操作'}), 403

    order.check_out_settled = True
    order.check_out_date = datetime.fromisoformat(check_out_date) if check_out_date else datetime.utcnow()
    if paid_amount is not None:
        order.paid_amount = float(paid_amount)
    order.check_out_evidence = json.dumps(evidence, ensure_ascii=False)
    order.version += 1

    missing_evidence = []
    if not order.booking_evidence or len(json.loads(order.booking_evidence)) == 0:
        missing_evidence.append('预订确认凭证')
    if not order.check_in_evidence or len(json.loads(order.check_in_evidence)) == 0:
        missing_evidence.append('入住登记凭证')
    if not evidence:
        missing_evidence.append('退房结算凭证')

    overdue_days = 0
    if order.planned_check_out and order.check_out_date:
        delta = (order.check_out_date - order.planned_check_out).days
        if delta > 0:
            overdue_days = delta

    if missing_evidence or overdue_days > 0:
        order.status = '异常'
        order.current_handler = '住客登记员'
        reasons = []
        if missing_evidence:
            reasons.append('缺少：' + '、'.join(missing_evidence))
        if overdue_days > 0:
            reasons.append(f'逾期 {overdue_days} 天未完成追溯')
        order.abnormal_reason = '；'.join(reasons)
        order.overdue_days = overdue_days
        order.audit_remark = '标记异常：' + order.abnormal_reason
        add_audit_trail(order.id, user, '退房结算', None, '异常', f'退房结算完成但{order.abnormal_reason}', json.dumps(evidence, ensure_ascii=False))
    else:
        order.status = '待确认'
        order.current_handler = '住客审核主管'
        order.audit_remark = '退房结算完成，待审核主管办理'
        add_audit_trail(order.id, user, '退房结算', None, '待确认', '退房结算完成，提交审核主管办理', json.dumps(evidence, ensure_ascii=False))

    db.session.commit()
    return jsonify({'code': 200, 'message': '退房结算成功', 'data': serialize_order(order, with_details=True)})


@app.route('/api/orders/<int:order_id>/handle', methods=['POST'])
@login_required
@role_required('auditor')
def handle_order(order_id):
    user = request.current_user
    order = db.session.get(GuestOrder, order_id)
    if not order:
        return jsonify({'code': 404, 'message': '订单不存在'}), 404
    if order.current_handler != '住客审核主管':
        return jsonify({'code': 403, 'message': f'当前订单由{order.current_handler or "已归档"}处理，仅处理人为住客审核主管时方可办理'}), 403

    data = request.get_json() or {}
    action_type = data.get('action', '')
    remark = data.get('remark', '')

    old_status = order.status
    old_handler = order.current_handler

    if order.status == '异常':
        if action_type == 'return_correct':
            order.current_handler = '住客登记员'
            order.version += 1
            order.audit_remark = f'退回补正：{remark}' if remark else '退回补正'
            add_audit_trail(order.id, user, '退回补正', old_status, order.status, remark or '客房主管退回登记员补正材料')
            db.session.commit()
            return jsonify({'code': 200, 'message': '已退回补正', 'data': serialize_order(order, with_details=True)})
        elif action_type == 'resolve':
            order.status = '待确认'
            order.current_handler = '住客审核主管'
            order.version += 1
            order.abnormal_reason = None
            order.overdue_days = 0
            order.audit_remark = f'异常解除：{remark}' if remark else '异常解除，待审核确认'
            add_audit_trail(order.id, user, '解除异常', old_status, '待确认', remark or '客房主管确认异常已处理')
            db.session.commit()
            return jsonify({'code': 200, 'message': '异常已解除', 'data': serialize_order(order, with_details=True)})

    if order.status == '待确认':
        if action_type == 'approve':
            order.status = '待确认'
            order.current_handler = '酒店集团复核负责人'
            order.version += 1
            order.audit_remark = f'审核主管办理完成：{remark}' if remark else '审核主管办理完成，提交复核负责人'
            add_audit_trail(order.id, user, '审核办理', old_status, order.status, remark or '客房主管确认办理通过，提交值班经理复核')
            db.session.commit()
            return jsonify({'code': 200, 'message': '办理完成，已提交复核', 'data': serialize_order(order, with_details=True)})
        elif action_type == 'return_correct':
            order.current_handler = '住客登记员'
            order.version += 1
            order.audit_remark = f'退回补正：{remark}' if remark else '退回补正'
            add_audit_trail(order.id, user, '退回补正', old_status, order.status, remark or '客房主管退回登记员补正')
            db.session.commit()
            return jsonify({'code': 200, 'message': '已退回补正', 'data': serialize_order(order, with_details=True)})

    return jsonify({'code': 400, 'message': '操作无效或状态不匹配'}), 400


@app.route('/api/orders/<int:order_id>/review', methods=['POST'])
@login_required
@role_required('reviewer')
def review_order(order_id):
    user = request.current_user
    order = db.session.get(GuestOrder, order_id)
    if not order:
        return jsonify({'code': 404, 'message': '订单不存在'}), 404
    if order.status == '异常':
        if order.current_handler != '住客审核主管':
            return jsonify({'code': 403, 'message': f'异常订单当前由{order.current_handler}处理，复核负责人需待主管处理后再操作'}), 403
    elif order.status == '待确认':
        if order.current_handler != '酒店集团复核负责人':
            return jsonify({'code': 403, 'message': f'订单当前由{order.current_handler}处理，复核负责人无权操作'}), 403
    else:
        return jsonify({'code': 403, 'message': f'订单已归档或状态不支持复核操作'}), 403

    data = request.get_json() or {}
    action_type = data.get('action', '')
    remark = data.get('remark', '')

    old_status = order.status

    if action_type == 'archive':
        if order.status == '异常':
            return jsonify({'code': 400, 'message': '异常订单需先处理异常再归档'}), 400
        order.status = '已复查'
        order.current_handler = ''
        order.version += 1
        order.audit_remark = f'复核通过归档：{remark}' if remark else '值班经理确认归档'
        add_audit_trail(order.id, user, '复核归档', old_status, '已复查', remark or '值班经理确认复核通过，订单归档')
        db.session.commit()
        return jsonify({'code': 200, 'message': '已复核归档', 'data': serialize_order(order, with_details=True)})
    elif action_type == 'return_correct':
        order.current_handler = '住客审核主管'
        order.version += 1
        order.audit_remark = f'复核退回：{remark}' if remark else '复核退回主管重审'
        add_audit_trail(order.id, user, '复核退回', old_status, order.status, remark or '值班经理退回主管重审')
        db.session.commit()
        return jsonify({'code': 200, 'message': '已退回重审', 'data': serialize_order(order, with_details=True)})
    elif action_type == 'mark_abnormal':
        order.status = '异常'
        order.current_handler = '住客审核主管'
        order.version += 1
        order.abnormal_reason = remark or '复核发现异常'
        order.audit_remark = f'复核标记异常：{remark}' if remark else '复核发现异常'
        add_audit_trail(order.id, user, '标记异常', old_status, '异常', remark or '值班经理复核发现异常')
        db.session.commit()
        return jsonify({'code': 200, 'message': '已标记异常', 'data': serialize_order(order, with_details=True)})

    return jsonify({'code': 400, 'message': '操作无效'}), 400


@app.route('/api/orders/<int:order_id>/correct', methods=['POST'])
@login_required
@role_required('registrar')
def correct_order(order_id):
    user = request.current_user
    order = db.session.get(GuestOrder, order_id)
    if not order:
        return jsonify({'code': 404, 'message': '订单不存在'}), 404
    if order.current_handler != '住客登记员':
        return jsonify({'code': 403, 'message': f'订单当前由{order.current_handler or "已归档"}处理，住客登记员仅可在本人担任处理人时补正'}), 403

    data = request.get_json() or {}
    booking_evidence = data.get('booking_evidence')
    check_in_evidence = data.get('check_in_evidence')
    check_out_evidence = data.get('check_out_evidence')
    remark = data.get('remark', '')
    room_no = data.get('room_no')
    paid_amount = data.get('paid_amount')

    updated = []
    if booking_evidence is not None:
        order.booking_evidence = json.dumps(booking_evidence, ensure_ascii=False)
        updated.append('预订凭证')
    if check_in_evidence is not None:
        order.check_in_evidence = json.dumps(check_in_evidence, ensure_ascii=False)
        updated.append('入住凭证')
    if check_out_evidence is not None:
        order.check_out_evidence = json.dumps(check_out_evidence, ensure_ascii=False)
        updated.append('退房凭证')
    if room_no:
        order.room_no = room_no
        updated.append('房号')
    if paid_amount is not None:
        order.paid_amount = float(paid_amount)
        updated.append('收款金额')

    if not updated:
        return jsonify({'code': 400, 'message': '未提供补正内容'}), 400

    all_evidence_ok = True
    booking_ev = json.loads(order.booking_evidence) if order.booking_evidence else []
    checkin_ev = json.loads(order.check_in_evidence) if order.check_in_evidence else []
    checkout_ev = json.loads(order.check_out_evidence) if order.check_out_evidence else []
    if not booking_ev:
        all_evidence_ok = False
    if not checkin_ev:
        all_evidence_ok = False
    if not checkout_ev:
        all_evidence_ok = False

    order.version += 1
    old_status = order.status
    if all_evidence_ok and order.overdue_days <= 0:
        order.status = '待确认'
        order.abnormal_reason = None
        order.current_handler = '住客审核主管'
        order.audit_remark = f'补正完成：{"、".join(updated)}'
        add_audit_trail(order.id, user, '补正提交', old_status, '待确认', f'{remark or "登记员补正完成"}。更新：{"、".join(updated)}')
    else:
        if all_evidence_ok:
            order.abnormal_reason = f'仍逾期 {order.overdue_days} 天'
        order.audit_remark = f'部分补正：{"、".join(updated)}'
        add_audit_trail(order.id, user, '部分补正', old_status, order.status, f'{remark or "登记员部分补正"}。更新：{"、".join(updated)}')

    db.session.commit()
    return jsonify({'code': 200, 'message': '补正提交成功', 'data': serialize_order(order, with_details=True)})


@app.route('/api/orders/batch', methods=['POST'])
@login_required
def batch_handle():
    user = request.current_user
    role = user.role
    data = request.get_json() or {}
    order_ids = data.get('order_ids', [])
    action = data.get('action', '')
    remark = data.get('remark', '')

    if not order_ids:
        return jsonify({'code': 400, 'message': '请选择订单'}), 400

    success_ids = []
    fail_results = []
    success_by_handler = {}
    fail_by_reason = {}

    for oid in order_ids:
        try:
            order = db.session.get(GuestOrder, oid)
            if not order:
                reason = '订单不存在'
                fail_results.append({'id': oid, 'reason': reason})
                fail_by_reason[reason] = fail_by_reason.get(reason, 0) + 1
                continue

            if role == 'auditor' and action == 'approve':
                if order.status == '待确认' and order.current_handler == '住客审核主管':
                    old_status = order.status
                    order.status = '待确认'
                    order.current_handler = '酒店集团复核负责人'
                    order.version += 1
                    order.audit_remark = '批量办理提交复核'
                    add_audit_trail(order.id, user, '批量办理', old_status, order.status, remark or '批量办理通过')
                    success_ids.append(oid)
                    h = order.current_handler or '已归档'
                    success_by_handler['住客审核主管'] = success_by_handler.get('住客审核主管', 0) + 1
                else:
                    reason = f'状态{order.status}或处理人{order.current_handler}不支持批量办理'
                    fail_results.append({'id': oid, 'reason': reason})
                    fail_by_reason[reason] = fail_by_reason.get(reason, 0) + 1
            elif role == 'reviewer' and action == 'archive':
                if order.status == '待确认' and order.current_handler == '酒店集团复核负责人':
                    old_status = order.status
                    order.status = '已复查'
                    order.current_handler = ''
                    order.version += 1
                    order.audit_remark = '批量归档'
                    add_audit_trail(order.id, user, '批量归档', old_status, '已复查', remark or '批量复核归档')
                    success_ids.append(oid)
                    success_by_handler['酒店集团复核负责人'] = success_by_handler.get('酒店集团复核负责人', 0) + 1
                else:
                    reason = f'状态{order.status}或处理人{order.current_handler}不支持批量归档'
                    fail_results.append({'id': oid, 'reason': reason})
                    fail_by_reason[reason] = fail_by_reason.get(reason, 0) + 1
            else:
                reason = '操作不支持或权限不足'
                fail_results.append({'id': oid, 'reason': reason})
                fail_by_reason[reason] = fail_by_reason.get(reason, 0) + 1
        except Exception as e:
            reason = str(e)
            fail_results.append({'id': oid, 'reason': reason})
            fail_by_reason[reason] = fail_by_reason.get(reason, 0) + 1

    batch_no = 'BATCH' + datetime.utcnow().strftime('%Y%m%d%H%M%S')

    batch = BatchResult(
        batch_no=batch_no,
        operator=user.display_name,
        operator_role=ROLES.get(role, role),
        action=action,
        total_count=len(order_ids),
        success_count=len(success_ids),
        fail_count=len(fail_results),
        details=json.dumps({
            'success_ids': success_ids,
            'success_by_handler': success_by_handler,
            'fails': fail_results,
            'fail_by_reason': fail_by_reason
        }, ensure_ascii=False)
    )
    db.session.add(batch)
    db.session.commit()

    return jsonify({
        'code': 200,
        'message': '批量操作完成',
        'data': {
            'batch_no': batch_no,
            'total': len(order_ids),
            'success': len(success_ids),
            'fail': len(fail_results),
            'success_by_handler': success_by_handler,
            'fail_by_reason': fail_by_reason,
            'success_ids': success_ids,
            'fail_details': fail_results
        }
    })


@app.route('/api/batch-results', methods=['GET'])
@login_required
def list_batch_results():
    user = request.current_user
    role = user.role
    query = BatchResult.query
    if role != 'reviewer':
        query = query.filter_by(operator_role=ROLES.get(role, role))
    results = query.order_by(BatchResult.created_at.desc()).limit(50).all()
    return jsonify({'code': 200, 'data': [{
        'id': r.id,
        'batch_no': r.batch_no,
        'operator': r.operator,
        'operator_role': r.operator_role,
        'action': r.action,
        'total_count': r.total_count,
        'success_count': r.success_count,
        'fail_count': r.fail_count,
        'details': json.loads(r.details) if r.details else {},
        'created_at': r.created_at.isoformat()
    } for r in results]})


@app.route('/api/appeals', methods=['GET'])
@login_required
def list_appeals():
    user = request.current_user
    role = user.role
    status = request.args.get('status', '')
    order_id = request.args.get('order_id', type=int)
    query = AbnormalAppeal.query
    query = apply_role_appeal_filter(role, query)
    if status and status in APPEAL_STATUSES:
        query = query.filter_by(appeal_status=status)
    if order_id:
        query = query.filter_by(order_id=order_id)
    appeals = query.order_by(AbnormalAppeal.created_at.desc()).all()
    return jsonify({'code': 200, 'data': [{
        'id': a.id,
        'appeal_no': a.appeal_no,
        'order_id': a.order_id,
        'order_no': a.guest_order.order_no if a.guest_order else '',
        'submitter': a.submitter,
        'submitter_role': a.submitter_role,
        'appeal_reason': a.appeal_reason,
        'appeal_status': a.appeal_status,
        'acceptor': a.acceptor,
        'reject_reason': a.reject_reason,
        'resubmit_count': a.resubmit_count,
        'evidence': json.loads(a.evidence) if a.evidence else [],
        'created_at': a.created_at.isoformat(),
        'updated_at': a.updated_at.isoformat()
    } for a in appeals]})


@app.route('/api/orders/<int:order_id>/appeals', methods=['POST'])
@login_required
@role_required('registrar', 'auditor')
def submit_appeal(order_id):
    user = request.current_user
    order = db.session.get(GuestOrder, order_id)
    if not order:
        return jsonify({'code': 404, 'message': '订单不存在'}), 404
    if order.status != '异常':
        return jsonify({'code': 400, 'message': '只有异常订单可申诉'}), 404

    expected_handler = ROLES.get(user.role, '')
    if order.current_handler != expected_handler:
        return jsonify({'code': 403, 'message': f'异常订单当前由{order.current_handler}处理，仅当前处理人可提交申诉'}), 403

    data = request.get_json() or {}
    reason = data.get('reason', '').strip()
    evidence = data.get('evidence', [])

    if not reason:
        return jsonify({'code': 400, 'message': '请填写申诉理由'}), 400

    appeal_no = 'AP' + datetime.utcnow().strftime('%Y%m%d%H%M%S') + str(uuid.uuid4().hex[:3]).upper()
    appeal = AbnormalAppeal(
        order_id=order_id,
        appeal_no=appeal_no,
        submitter=user.display_name,
        submitter_role=ROLES.get(user.role, user.role),
        appeal_reason=reason,
        appeal_status='待受理',
        evidence=json.dumps(evidence, ensure_ascii=False)
    )
    db.session.add(appeal)
    add_audit_trail(order_id, user, '提交申诉', order.status, order.status, f'申诉编号{appeal_no}：{reason}')
    db.session.commit()
    return jsonify({'code': 200, 'message': '申诉提交成功', 'data': {'appeal_no': appeal_no}})


@app.route('/api/appeals/<int:appeal_id>/accept', methods=['POST'])
@login_required
@role_required('reviewer')
def accept_appeal(appeal_id):
    user = request.current_user
    appeal = db.session.get(AbnormalAppeal, appeal_id)
    if not appeal:
        return jsonify({'code': 404, 'message': '申诉不存在'}), 404
    if appeal.appeal_status != '待受理':
        return jsonify({'code': 400, 'message': '申诉状态不是待受理'}), 400

    appeal.appeal_status = '已受理'
    appeal.acceptor = user.display_name
    add_audit_trail(appeal.order_id, user, '受理申诉', '异常', '异常', f'受理申诉{appeal.appeal_no}')
    db.session.commit()
    return jsonify({'code': 200, 'message': '申诉已受理'})


@app.route('/api/appeals/<int:appeal_id>/reject', methods=['POST'])
@login_required
@role_required('reviewer')
def reject_appeal(appeal_id):
    user = request.current_user
    appeal = db.session.get(AbnormalAppeal, appeal_id)
    if not appeal:
        return jsonify({'code': 404, 'message': '申诉不存在'}), 404
    if appeal.appeal_status not in ['待受理', '已受理']:
        return jsonify({'code': 400, 'message': '申诉状态不支持驳回'}), 400

    data = request.get_json() or {}
    reason = data.get('reason', '').strip()
    if not reason:
        return jsonify({'code': 400, 'message': '请填写驳回理由'}), 400

    appeal.appeal_status = '驳回补正'
    appeal.acceptor = user.display_name
    appeal.reject_reason = reason
    add_audit_trail(appeal.order_id, user, '驳回申诉', '异常', '异常', f'驳回申诉{appeal.appeal_no}：{reason}')
    db.session.commit()
    return jsonify({'code': 200, 'message': '申诉已驳回补正'})


@app.route('/api/appeals/<int:appeal_id>/resubmit', methods=['POST'])
@login_required
@role_required('registrar', 'auditor')
def resubmit_appeal(appeal_id):
    user = request.current_user
    appeal = db.session.get(AbnormalAppeal, appeal_id)
    if not appeal:
        return jsonify({'code': 404, 'message': '申诉不存在'}), 404
    if appeal.appeal_status != '驳回补正':
        return jsonify({'code': 400, 'message': '只有被驳回的申诉可以再次提交'}), 400

    user_handler_name = ROLES.get(user.role, '')
    is_submitter_self = appeal.submitter == user.display_name and appeal.submitter_role == user_handler_name
    is_auditor_helping_registrar = (
        user.role == 'auditor' and appeal.submitter_role == '住客登记员'
    )
    if not (is_submitter_self or is_auditor_helping_registrar):
        return jsonify({'code': 403, 'message': f'仅申诉提交人（{appeal.submitter_role}）或其上级主管可重新提交该申诉'}), 403

    order = appeal.guest_order
    if order and order.current_handler != user_handler_name:
        return jsonify({'code': 403, 'message': f'关联订单当前由{order.current_handler}处理，您无权重新提交申诉'}), 403

    data = request.get_json() or {}
    reason = data.get('reason', appeal.appeal_reason)
    evidence = data.get('evidence', [])

    appeal.appeal_reason = reason
    appeal.appeal_status = '待受理'
    appeal.reject_reason = None
    appeal.resubmit_count += 1
    if evidence:
        appeal.evidence = json.dumps(evidence, ensure_ascii=False)
    add_audit_trail(appeal.order_id, user, '再次提交申诉', '异常', '异常', f'申诉{appeal.appeal_no}第{appeal.resubmit_count}次提交：{reason}')
    db.session.commit()
    return jsonify({'code': 200, 'message': '申诉再次提交成功'})


@app.route('/api/appeals/<int:appeal_id>/approve', methods=['POST'])
@login_required
@role_required('reviewer')
def approve_appeal(appeal_id):
    user = request.current_user
    appeal = db.session.get(AbnormalAppeal, appeal_id)
    if not appeal:
        return jsonify({'code': 404, 'message': '申诉不存在'}), 404
    if appeal.appeal_status != '已受理':
        return jsonify({'code': 400, 'message': '只有已受理的申诉可审批通过'}), 400

    appeal.appeal_status = '申诉通过'
    order = appeal.guest_order
    if order:
        old_status = order.status
        order.status = '待确认'
        order.abnormal_reason = None
        order.overdue_days = 0
        order.current_handler = '住客审核主管'
        order.version += 1
        order.audit_remark = f'申诉通过，恢复待确认：{appeal.appeal_reason}'
        add_audit_trail(order.id, user, '申诉通过', old_status, '待确认', f'申诉{appeal.appeal_no}审批通过')
    db.session.commit()
    return jsonify({'code': 200, 'message': '申诉通过，订单状态已更新'})


@app.route('/api/stats', methods=['GET'])
@login_required
def get_stats():
    user = request.current_user
    role = user.role
    base_query = GuestOrder.query
    base_query = apply_role_order_filter(role, base_query)

    total = base_query.count()
    pending = base_query.filter_by(status='待确认').count()
    abnormal = base_query.filter_by(status='异常').count()
    reviewed = base_query.filter_by(status='已复查').count()

    return jsonify({
        'code': 200,
        'data': {
            'total': total,
            '待确认': pending,
            '异常': abnormal,
            '已复查': reviewed
        }
    })


if __name__ == '__main__':
    with app.app_context():
        db.create_all()
        print('Database initialized at port 8002')
    app.run(host='0.0.0.0', port=8002, debug=True)
