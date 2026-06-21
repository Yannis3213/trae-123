import json
import uuid
import datetime
from datetime import date, timedelta
from flask import Blueprint, request, jsonify
from sqlalchemy import or_, and_
from models import db, User, DemandTicket, TicketTimeline, BatchResult
from routes.auth import token_required

tickets_bp = Blueprint('tickets', __name__, url_prefix='/api')

VALID_STATUSES = ['待补正', '办理中', '复核中', '已办结', '已归档']
VALID_PRIORITIES = ['高', '中', '低']
VALID_ROLES = ['CSM客户成功经理', 'DELIVERY交付顾问', 'LEADER客户成功负责人']


def generate_ticket_no():
    today = date.today()
    prefix = f"D{today.year}{today.month:02d}"
    last_ticket = DemandTicket.query.filter(
        DemandTicket.ticket_no.like(f'{prefix}%')
    ).order_by(DemandTicket.ticket_no.desc()).first()
    if last_ticket:
        try:
            seq = int(last_ticket.ticket_no[-3:]) + 1
        except (ValueError, TypeError):
            seq = 1
    else:
        seq = 1
    return f'{prefix}{seq:03d}'


def add_timeline(ticket_id, action, operator, status_before, status_after,
                 remark=None, evidence=None, anomaly_reason=None):
    timeline = TicketTimeline(
        ticket_id=ticket_id,
        action=action,
        operator_id=operator.id if operator else None,
        operator_name=operator.name if operator else None,
        operator_role=operator.role if operator else None,
        status_before=status_before,
        status_after=status_after,
        remark=remark,
        anomaly_reason=anomaly_reason
    )
    if evidence:
        timeline.set_evidence_list(evidence)
    db.session.add(timeline)


def clean_evidence_urls(raw_input):
    """统一证据附件入参清洗：过滤空值、去重、校验前缀，返回稳定 URL 列表。"""
    if raw_input is None:
        return []
    if isinstance(raw_input, str):
        try:
            raw_list = json.loads(raw_input)
        except (ValueError, TypeError):
            raw_list = [raw_input] if raw_input.strip() else []
    elif isinstance(raw_input, list):
        raw_list = raw_input
    else:
        return []

    cleaned = []
    seen = set()
    for item in raw_list:
        if not item:
            continue
        url = item if isinstance(item, str) else item.get('url') if isinstance(item, dict) else None
        if not url:
            continue
        url = url.strip()
        if not url:
            continue
        # 允许本地 /uploads/ 前缀或完整 http(s) URL
        if not (url.startswith('/uploads/') or url.startswith('http://') or url.startswith('https://')):
            continue
        if url in seen:
            continue
        seen.add(url)
        cleaned.append(url)
    return cleaned


def resolve_leader_user(leader_id_param=None, ticket=None):
    """统一复核人解析：优先使用入参，其次取单据已有，最后取第一个 LEADER 角色用户。"""
    leader = None
    if leader_id_param:
        leader = User.query.get(leader_id_param)
        if leader and leader.role != 'LEADER客户成功负责人':
            leader = None
    if not leader and ticket and ticket.leader_id:
        leader = User.query.get(ticket.leader_id)
        if leader and leader.role != 'LEADER客户成功负责人':
            leader = None
    if not leader:
        leader = User.query.filter_by(role='LEADER客户成功负责人').first()
    return leader


def apply_complete_delivery(ticket, current_user, evidence_urls, leader_user, remark=None):
    """单条/批量共用的完成办理状态规则：合并证据、清空异常原因、设置状态和处理人。
    返回 (is_ok, fail_reason, old_status, new_status, applied_evidence)"""
    old_status = ticket.status

    # 状态校验
    if old_status != '办理中':
        return False, f'状态不允许：当前状态为[{old_status}]', old_status, None, []

    # 权限校验
    if current_user.role not in ['DELIVERY交付顾问', 'LEADER客户成功负责人']:
        return False, '无权限：仅DELIVERY交付顾问、LEADER客户成功负责人可执行此操作', old_status, None, []

    if current_user.role == 'DELIVERY交付顾问' and ticket.delivery_id != current_user.id:
        return False, '无权限：非指定交付顾问', old_status, None, []

    # 证据校验
    if not evidence_urls:
        return False, '信息不完整：缺少办理证据附件', old_status, None, []

    # 合并证据
    existing = ticket.get_evidence_urls()
    combined = existing + [u for u in evidence_urls if u not in existing]
    ticket.set_evidence_urls(combined)

    # 设置复核人
    if leader_user:
        ticket.leader_id = leader_user.id

    # 清空异常原因，流转状态
    ticket.anomaly_reason = None
    ticket.status = '复核中'
    ticket.current_handler_role = 'LEADER客户成功负责人'

    applied_evidence = evidence_urls
    new_status = '复核中'
    return True, None, old_status, new_status, applied_evidence


def get_date_info(ticket):
    if not ticket.due_date:
        return 'normal'
    today = date.today()
    if ticket.due_date < today:
        return 'overdue'
    elif ticket.due_date <= today + timedelta(days=3):
        return 'urgent'
    return 'normal'


@tickets_bp.route('/demand-tickets', methods=['GET'])
@token_required
def get_tickets(current_user):
    try:
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 10, type=int)
        status = request.args.get('status')
        priority = request.args.get('priority')
        date_group = request.args.get('date_group')
        keyword = request.args.get('keyword')
        my_role = request.args.get('my_role', type=bool)

        query = DemandTicket.query

        if my_role:
            if current_user.role == 'CSM客户成功经理':
                query = query.filter(DemandTicket.csm_id == current_user.id)
            elif current_user.role == 'DELIVERY交付顾问':
                query = query.filter(DemandTicket.delivery_id == current_user.id)
            elif current_user.role == 'LEADER客户成功负责人':
                query = query.filter(DemandTicket.leader_id == current_user.id)

        if status:
            status_list = status.split(',')
            query = query.filter(DemandTicket.status.in_(status_list))

        if priority:
            query = query.filter(DemandTicket.priority == priority)

        if keyword:
            like_pattern = f'%{keyword}%'
            query = query.filter(or_(
                DemandTicket.ticket_no.like(like_pattern),
                DemandTicket.title.like(like_pattern),
                DemandTicket.customer_name.like(like_pattern)
            ))

        query = query.order_by(DemandTicket.updated_at.desc(), DemandTicket.id.desc())
        all_tickets = query.all()

        filtered_tickets = all_tickets
        if date_group:
            filtered_tickets = [t for t in all_tickets if get_date_info(t) == date_group]

        start = (page - 1) * per_page
        end = start + per_page
        paginated = filtered_tickets[start:end]

        tickets_data = []
        for t in paginated:
            d = t.to_dict()
            d['date_group'] = get_date_info(t)
            tickets_data.append(d)

        overdue = sum(1 for t in all_tickets if get_date_info(t) == 'overdue')
        urgent = sum(1 for t in all_tickets if get_date_info(t) == 'urgent')
        normal = sum(1 for t in all_tickets if get_date_info(t) == 'normal')

        return jsonify({
            'code': 200,
            'message': '获取成功',
            'data': {
                'list': tickets_data,
                'pagination': {
                    'page': page,
                    'per_page': per_page,
                    'total': len(filtered_tickets),
                    'total_pages': (len(filtered_tickets) + per_page - 1) // per_page
                },
                'date_groups': {
                    'overdue': overdue,
                    'urgent': urgent,
                    'normal': normal
                }
            }
        }), 200
    except Exception as e:
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500


@tickets_bp.route('/demand-tickets/statistics', methods=['GET'])
@token_required
def get_statistics(current_user):
    try:
        all_tickets = DemandTicket.query.all()
        status_counts = {s: 0 for s in VALID_STATUSES}
        priority_counts = {p: 0 for p in VALID_PRIORITIES}
        overdue = 0
        urgent = 0
        normal = 0

        for t in all_tickets:
            if t.status in status_counts:
                status_counts[t.status] += 1
            if t.priority in priority_counts:
                priority_counts[t.priority] += 1
            dg = get_date_info(t)
            if dg == 'overdue':
                overdue += 1
            elif dg == 'urgent':
                urgent += 1
            else:
                normal += 1

        my_pending = 0
        if current_user.role == 'CSM客户成功经理':
            my_pending = DemandTicket.query.filter(
                DemandTicket.csm_id == current_user.id,
                DemandTicket.status.in_(['待补正'])
            ).count()
        elif current_user.role == 'DELIVERY交付顾问':
            my_pending = DemandTicket.query.filter(
                DemandTicket.delivery_id == current_user.id,
                DemandTicket.status.in_(['办理中'])
            ).count()
        elif current_user.role == 'LEADER客户成功负责人':
            my_pending = DemandTicket.query.filter(
                DemandTicket.leader_id == current_user.id,
                DemandTicket.status.in_(['复核中'])
            ).count()

        recent = DemandTicket.query.order_by(DemandTicket.updated_at.desc()).limit(5).all()
        recent_data = []
        for t in recent:
            d = t.to_dict()
            d['date_group'] = get_date_info(t)
            recent_data.append(d)

        return jsonify({
            'code': 200,
            'message': '获取成功',
            'data': {
                'status_counts': status_counts,
                'priority_counts': priority_counts,
                'date_counts': {
                    'overdue': overdue,
                    'urgent': urgent,
                    'normal': normal
                },
                'my_pending': my_pending,
                'total': len(all_tickets),
                'recent_tickets': recent_data
            }
        }), 200
    except Exception as e:
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500


@tickets_bp.route('/demand-tickets/<int:ticket_id>', methods=['GET'])
@token_required
def get_ticket_detail(current_user, ticket_id):
    try:
        ticket = DemandTicket.query.get(ticket_id)
        if not ticket:
            return jsonify({'code': 404, 'message': '需求跟踪单不存在', 'data': None}), 404

        data = ticket.to_dict(include_timeline=True)
        data['date_group'] = get_date_info(ticket)
        return jsonify({
            'code': 200,
            'message': '获取成功',
            'data': data
        }), 200
    except Exception as e:
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500


@tickets_bp.route('/demand-tickets', methods=['POST'])
@token_required
def create_ticket(current_user):
    try:
        if current_user.role not in ['CSM客户成功经理', 'LEADER客户成功负责人']:
            return jsonify({'code': 403, 'message': '无权限创建需求跟踪单', 'data': None}), 403

        data = request.get_json() or {}
        title = data.get('title', '').strip()
        customer_name = data.get('customer_name', '').strip()
        customer_contact = data.get('customer_contact', '').strip()
        demand_desc = data.get('demand_desc', '').strip()
        priority = data.get('priority', '中')
        due_date_str = data.get('due_date')
        delivery_id = data.get('delivery_id')
        evidence_urls = clean_evidence_urls(data.get('evidence_urls'))
        remark = data.get('remark', '')

        if not title or not customer_name or not demand_desc:
            return jsonify({'code': 400, 'message': '标题、客户名称、需求描述不能为空', 'data': None}), 400

        if priority not in VALID_PRIORITIES:
            return jsonify({'code': 400, 'message': '优先级无效', 'data': None}), 400

        info_complete = all([
            title, customer_name, demand_desc,
            customer_contact, due_date_str, delivery_id
        ])
        status = '办理中' if info_complete else '待补正'

        due_date = None
        if due_date_str:
            try:
                due_date = datetime.datetime.strptime(due_date_str, '%Y-%m-%d').date()
            except ValueError:
                return jsonify({'code': 400, 'message': '截止日期格式无效，应为 YYYY-MM-DD', 'data': None}), 400

        delivery_user = None
        if delivery_id:
            delivery_user = User.query.get(delivery_id)
            if not delivery_user or delivery_user.role != 'DELIVERY交付顾问':
                return jsonify({'code': 400, 'message': '指定的交付顾问无效', 'data': None}), 400

        ticket = DemandTicket(
            ticket_no=generate_ticket_no(),
            title=title,
            customer_name=customer_name,
            customer_contact=customer_contact,
            demand_desc=demand_desc,
            priority=priority,
            due_date=due_date,
            status=status,
            csm_id=current_user.id,
            delivery_id=delivery_id if info_complete else delivery_id,
            current_handler_role='DELIVERY交付顾问' if info_complete else 'CSM客户成功经理'
        )
        if evidence_urls:
            ticket.set_evidence_urls(evidence_urls)

        db.session.add(ticket)
        db.session.flush()

        add_timeline(
            ticket_id=ticket.id,
            action='登记',
            operator=current_user,
            status_before=None,
            status_after=status,
            remark=remark if remark else None,
            evidence=evidence_urls if evidence_urls else None
        )

        db.session.commit()
        return jsonify({
            'code': 200,
            'message': '创建成功',
            'data': ticket.to_dict(include_timeline=True)
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500


@tickets_bp.route('/demand-tickets/<int:ticket_id>/rectify', methods=['PUT'])
@token_required
def rectify_ticket(current_user, ticket_id):
    try:
        ticket = DemandTicket.query.get(ticket_id)
        if not ticket:
            return jsonify({'code': 404, 'message': '需求跟踪单不存在', 'data': None}), 404

        if ticket.status != '待补正':
            return jsonify({'code': 400, 'message': '仅待补正状态的单据可以补正', 'data': None}), 400

        if ticket.csm_id != current_user.id and current_user.role not in ['LEADER客户成功负责人']:
            return jsonify({'code': 403, 'message': '无权限补正该单据', 'data': None}), 403

        data = request.get_json() or {}
        old_status = ticket.status

        if 'title' in data and data['title'].strip():
            ticket.title = data['title'].strip()
        if 'customer_name' in data and data['customer_name'].strip():
            ticket.customer_name = data['customer_name'].strip()
        if 'customer_contact' in data:
            ticket.customer_contact = data['customer_contact'].strip()
        if 'demand_desc' in data and data['demand_desc'].strip():
            ticket.demand_desc = data['demand_desc'].strip()
        if 'priority' in data:
            if data['priority'] not in VALID_PRIORITIES:
                return jsonify({'code': 400, 'message': '优先级无效', 'data': None}), 400
            ticket.priority = data['priority']
        if 'due_date' in data:
            if data['due_date']:
                try:
                    ticket.due_date = datetime.datetime.strptime(data['due_date'], '%Y-%m-%d').date()
                except ValueError:
                    return jsonify({'code': 400, 'message': '截止日期格式无效', 'data': None}), 400
            else:
                ticket.due_date = None
        if 'delivery_id' in data:
            if data['delivery_id']:
                delivery_user = User.query.get(data['delivery_id'])
                if not delivery_user or delivery_user.role != 'DELIVERY交付顾问':
                    return jsonify({'code': 400, 'message': '指定的交付顾问无效', 'data': None}), 400
                ticket.delivery_id = data['delivery_id']
            else:
                ticket.delivery_id = None

        evidence_urls = None
        if 'evidence_urls' in data:
            evidence_urls = clean_evidence_urls(data.get('evidence_urls'))
            ticket.set_evidence_urls(evidence_urls)

        anomaly_reason = data.get('anomaly_reason')
        if anomaly_reason is not None:
            ticket.anomaly_reason = anomaly_reason.strip() if anomaly_reason.strip() else None

        info_complete = all([
            ticket.title, ticket.customer_name, ticket.demand_desc,
            ticket.customer_contact, ticket.due_date, ticket.delivery_id
        ])
        submit_now = data.get('submit_now', False)

        new_status = old_status
        action = '补正'
        new_handler_role = ticket.current_handler_role

        if info_complete and submit_now:
            new_status = '办理中'
            action = '提交办理'
            new_handler_role = 'DELIVERY交付顾问'
            ticket.status = new_status
            ticket.current_handler_role = new_handler_role

        remark = data.get('remark', '')

        add_timeline(
            ticket_id=ticket.id,
            action=action,
            operator=current_user,
            status_before=old_status,
            status_after=new_status,
            remark=remark if remark else None,
            evidence=evidence_urls if evidence_urls else None,
            anomaly_reason=ticket.anomaly_reason
        )

        db.session.commit()
        return jsonify({
            'code': 200,
            'message': '操作成功',
            'data': ticket.to_dict(include_timeline=True)
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500


@tickets_bp.route('/demand-tickets/<int:ticket_id>/submit-delivery', methods=['PUT'])
@token_required
def submit_delivery(current_user, ticket_id):
    try:
        ticket = DemandTicket.query.get(ticket_id)
        if not ticket:
            return jsonify({'code': 404, 'message': '需求跟踪单不存在', 'data': None}), 404

        if ticket.csm_id != current_user.id and current_user.role not in ['LEADER客户成功负责人']:
            return jsonify({'code': 403, 'message': '无权限提交该单据', 'data': None}), 403

        if ticket.status not in ['待补正', '办理中']:
            return jsonify({'code': 400, 'message': f'当前状态({ticket.status})不允许提交办理', 'data': None}), 403

        data = request.get_json() or {}
        delivery_id = data.get('delivery_id') or ticket.delivery_id

        if not delivery_id:
            return jsonify({'code': 400, 'message': '请指定交付顾问', 'data': None}), 400

        delivery_user = User.query.get(delivery_id)
        if not delivery_user or delivery_user.role != 'DELIVERY交付顾问':
            return jsonify({'code': 400, 'message': '指定的交付顾问无效', 'data': None}), 400

        if not all([ticket.customer_contact, ticket.due_date]):
            return jsonify({'code': 400, 'message': '信息不完整，请先补正联系人信息和截止日期', 'data': None}), 400

        old_status = ticket.status
        ticket.delivery_id = delivery_id
        ticket.status = '办理中'
        ticket.current_handler_role = 'DELIVERY交付顾问'

        evidence_urls = clean_evidence_urls(data.get('evidence_urls'))
        if evidence_urls:
            existing = ticket.get_evidence_urls()
            combined = existing + [u for u in evidence_urls if u not in existing]
            ticket.set_evidence_urls(combined)

        remark = data.get('remark', '')

        add_timeline(
            ticket_id=ticket.id,
            action='提交办理',
            operator=current_user,
            status_before=old_status,
            status_after='办理中',
            remark=remark if remark else None,
            evidence=evidence_urls if evidence_urls else None
        )

        db.session.commit()
        return jsonify({
            'code': 200,
            'message': '提交成功',
            'data': ticket.to_dict(include_timeline=True)
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500


@tickets_bp.route('/demand-tickets/<int:ticket_id>/complete-delivery', methods=['PUT'])
@token_required
def complete_delivery(current_user, ticket_id):
    try:
        ticket = DemandTicket.query.get(ticket_id)
        if not ticket:
            return jsonify({'code': 404, 'message': '需求跟踪单不存在', 'data': None}), 404

        data = request.get_json() or {}
        evidence_urls = clean_evidence_urls(data.get('evidence_urls'))
        leader_user = resolve_leader_user(data.get('leader_id'), ticket)
        remark = data.get('remark', '')

        ok, fail_reason, old_status, new_status, applied_evidence = apply_complete_delivery(
            ticket, current_user, evidence_urls, leader_user, remark
        )

        if not ok:
            if fail_reason and fail_reason.startswith('无权限'):
                return jsonify({'code': 403, 'message': fail_reason, 'data': None}), 403
            return jsonify({'code': 400, 'message': fail_reason, 'data': None}), 400

        add_timeline(ticket.id, '办理完成', current_user, old_status, new_status,
                     remark if remark else None, applied_evidence)

        db.session.commit()
        return jsonify({
            'code': 200,
            'message': '办理完成，已提交复核',
            'data': ticket.to_dict(include_timeline=True)
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500


@tickets_bp.route('/demand-tickets/<int:ticket_id>/review', methods=['PUT'])
@token_required
def review_ticket(current_user, ticket_id):
    try:
        ticket = DemandTicket.query.get(ticket_id)
        if not ticket:
            return jsonify({'code': 404, 'message': '需求跟踪单不存在', 'data': None}), 404

        if ticket.status != '复核中':
            return jsonify({'code': 400, 'message': f'当前状态({ticket.status})不允许复核', 'data': None}), 400

        if current_user.role != 'LEADER客户成功负责人':
            return jsonify({'code': 403, 'message': '仅客户成功负责人可以复核', 'data': None}), 403

        if ticket.leader_id and ticket.leader_id != current_user.id:
            return jsonify({'code': 403, 'message': '无权限复核该单据', 'data': None}), 403

        data = request.get_json() or {}
        pass_review = data.get('pass', False)
        remark = data.get('remark', '')
        anomaly_reason = data.get('anomaly_reason', '')

        old_status = ticket.status
        action = '复核通过' if pass_review else '复核驳回'

        if pass_review:
            ticket.status = '已办结'
            ticket.current_handler_role = None
            ticket.anomaly_reason = None
        else:
            if not anomaly_reason.strip():
                return jsonify({'code': 400, 'message': '驳回需填写异常原因', 'data': None}), 400
            ticket.status = '待补正'
            ticket.current_handler_role = 'CSM客户成功经理'
            ticket.anomaly_reason = anomaly_reason.strip()

        add_timeline(
            ticket_id=ticket.id,
            action=action,
            operator=current_user,
            status_before=old_status,
            status_after=ticket.status,
            remark=remark if remark else None,
            anomaly_reason=anomaly_reason.strip() if anomaly_reason.strip() else None
        )

        db.session.commit()
        return jsonify({
            'code': 200,
            'message': f'复核{"通过" if pass_review else "驳回"}成功',
            'data': ticket.to_dict(include_timeline=True)
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500


@tickets_bp.route('/demand-tickets/<int:ticket_id>/archive', methods=['PUT'])
@token_required
def archive_ticket(current_user, ticket_id):
    try:
        ticket = DemandTicket.query.get(ticket_id)
        if not ticket:
            return jsonify({'code': 404, 'message': '需求跟踪单不存在', 'data': None}), 404

        if ticket.status != '已办结':
            return jsonify({'code': 400, 'message': f'当前状态({ticket.status})不允许归档', 'data': None}), 400

        if current_user.role not in ['LEADER客户成功负责人', 'CSM客户成功经理']:
            return jsonify({'code': 403, 'message': '无权限归档该单据', 'data': None}), 403

        data = request.get_json() or {}
        remark = data.get('remark', '')

        old_status = ticket.status
        ticket.status = '已归档'
        ticket.current_handler_role = None

        add_timeline(
            ticket_id=ticket.id,
            action='归档',
            operator=current_user,
            status_before=old_status,
            status_after='已归档',
            remark=remark if remark else None
        )

        db.session.commit()
        return jsonify({
            'code': 200,
            'message': '归档成功',
            'data': ticket.to_dict(include_timeline=True)
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500


@tickets_bp.route('/demand-tickets/batch', methods=['POST'])
@token_required
def batch_operation(current_user):
    try:
        data = request.get_json() or {}
        action = data.get('action', '')
        ticket_ids = data.get('ticket_ids', [])
        extra = data.get('extra', {})

        if not action or not ticket_ids:
            return jsonify({'code': 400, 'message': '操作类型和单据ID不能为空', 'data': None}), 400

        if action == 'complete_delivery':
            ev = clean_evidence_urls(extra.get('evidence_urls'))
            if not ev:
                return jsonify({'code': 400, 'message': '批量完成办理需上传证据附件', 'data': None}), 400

        if action == 'review_reject':
            reason = extra.get('anomaly_reason', '').strip()
            if not reason:
                return jsonify({'code': 400, 'message': '批量复核驳回需填写异常原因', 'data': None}), 400

        valid_actions = ['submit_delivery', 'complete_delivery', 'review_pass', 'review_reject', 'archive', 'rectify']
        if action not in valid_actions:
            return jsonify({'code': 400, 'message': '无效的批量操作类型', 'data': None}), 400

        batch_id = f"BATCH-{uuid.uuid4().hex[:12].upper()}"
        results = []
        success_count = 0
        fail_count = 0

        for tid in ticket_ids:
            try:
                ticket = DemandTicket.query.get(tid)
                if not ticket:
                    fail_count += 1
                    results.append({'ticket_id': tid, 'ticket_no': '', 'success': False, 'message': '单据不存在', 'fail_reason': '单据不存在', 'status_before': None, 'status_after': None, 'evidence': None, 'anomaly_reason': None})
                    continue

                msg = ''
                old_status = ticket.status
                evidence_urls = None
                reason = None

                if action == 'submit_delivery':
                    if current_user.role not in ['CSM客户成功经理', 'LEADER客户成功负责人']:
                        fail_count += 1
                        results.append({'ticket_id': tid, 'ticket_no': ticket.ticket_no, 'success': False, 'message': '无权限：仅CSM客户成功经理、LEADER客户成功负责人可执行此操作', 'fail_reason': '无权限：仅CSM客户成功经理、LEADER客户成功负责人可执行此操作', 'status_before': ticket.status, 'status_after': None, 'evidence': None, 'anomaly_reason': None})
                        continue
                    if ticket.status not in ['待补正', '办理中']:
                        fail_count += 1
                        results.append({'ticket_id': tid, 'ticket_no': ticket.ticket_no, 'success': False, 'message': f'状态不允许：当前状态为[{ticket.status}]', 'fail_reason': f'状态不允许：当前状态为[{ticket.status}]', 'status_before': ticket.status, 'status_after': None, 'evidence': None, 'anomaly_reason': None})
                        continue
                    if not all([ticket.customer_contact, ticket.due_date, ticket.delivery_id]):
                        fail_count += 1
                        results.append({'ticket_id': tid, 'ticket_no': ticket.ticket_no, 'success': False, 'message': '信息不完整：缺少客户联系人/截止日期/交付顾问', 'fail_reason': '信息不完整：缺少客户联系人/截止日期/交付顾问', 'status_before': ticket.status, 'status_after': None, 'evidence': None, 'anomaly_reason': None})
                        continue
                    ticket.status = '办理中'
                    ticket.current_handler_role = 'DELIVERY交付顾问'
                    add_timeline(ticket.id, '提交办理', current_user, old_status, '办理中', remark=extra.get('remark'))
                    msg = '提交办理成功'

                elif action == 'complete_delivery':
                    evidence_urls = clean_evidence_urls(extra.get('evidence_urls'))
                    leader_user = resolve_leader_user(extra.get('leader_id'))
                    ok, fail_reason, status_before, status_after, applied_evidence = apply_complete_delivery(
                        ticket, current_user, evidence_urls, leader_user, extra.get('remark')
                    )
                    if not ok:
                        fail_count += 1
                        results.append({'ticket_id': tid, 'ticket_no': ticket.ticket_no, 'success': False, 'message': fail_reason, 'fail_reason': fail_reason, 'status_before': status_before, 'status_after': None, 'evidence': None, 'anomaly_reason': None})
                        continue
                    add_timeline(ticket.id, '办理完成', current_user, status_before, status_after,
                                 remark=extra.get('remark'), evidence=applied_evidence)
                    evidence_urls = applied_evidence
                    old_status = status_before
                    msg = '办理完成成功'

                elif action == 'review_pass':
                    if current_user.role != 'LEADER客户成功负责人':
                        fail_count += 1
                        results.append({'ticket_id': tid, 'ticket_no': ticket.ticket_no, 'success': False, 'message': '无权限：仅LEADER客户成功负责人可执行此操作', 'fail_reason': '无权限：仅LEADER客户成功负责人可执行此操作', 'status_before': ticket.status, 'status_after': None, 'evidence': None, 'anomaly_reason': None})
                        continue
                    if ticket.status != '复核中':
                        fail_count += 1
                        results.append({'ticket_id': tid, 'ticket_no': ticket.ticket_no, 'success': False, 'message': f'状态不允许：当前状态为[{ticket.status}]', 'fail_reason': f'状态不允许：当前状态为[{ticket.status}]', 'status_before': ticket.status, 'status_after': None, 'evidence': None, 'anomaly_reason': None})
                        continue
                    ticket.status = '已办结'
                    ticket.current_handler_role = None
                    ticket.anomaly_reason = None
                    add_timeline(ticket.id, '复核通过', current_user, old_status, '已办结', remark=extra.get('remark'))
                    msg = '复核通过成功'

                elif action == 'review_reject':
                    if current_user.role != 'LEADER客户成功负责人':
                        fail_count += 1
                        results.append({'ticket_id': tid, 'ticket_no': ticket.ticket_no, 'success': False, 'message': '无权限：仅LEADER客户成功负责人可执行此操作', 'fail_reason': '无权限：仅LEADER客户成功负责人可执行此操作', 'status_before': ticket.status, 'status_after': None, 'evidence': None, 'anomaly_reason': None})
                        continue
                    if ticket.status != '复核中':
                        fail_count += 1
                        results.append({'ticket_id': tid, 'ticket_no': ticket.ticket_no, 'success': False, 'message': f'状态不允许：当前状态为[{ticket.status}]', 'fail_reason': f'状态不允许：当前状态为[{ticket.status}]', 'status_before': ticket.status, 'status_after': None, 'evidence': None, 'anomaly_reason': None})
                        continue
                    reason = extra.get('anomaly_reason', '批量复核驳回')
                    ticket.status = '待补正'
                    ticket.current_handler_role = 'CSM客户成功经理'
                    ticket.anomaly_reason = reason
                    add_timeline(ticket.id, '复核驳回', current_user, old_status, '待补正',
                                 remark=extra.get('remark'), anomaly_reason=reason)
                    msg = '复核驳回成功'

                elif action == 'archive':
                    if current_user.role not in ['LEADER客户成功负责人', 'CSM客户成功经理']:
                        fail_count += 1
                        results.append({'ticket_id': tid, 'ticket_no': ticket.ticket_no, 'success': False, 'message': '无权限：仅LEADER客户成功负责人、CSM客户成功经理可执行此操作', 'fail_reason': '无权限：仅LEADER客户成功负责人、CSM客户成功经理可执行此操作', 'status_before': ticket.status, 'status_after': None, 'evidence': None, 'anomaly_reason': None})
                        continue
                    if ticket.status != '已办结':
                        fail_count += 1
                        results.append({'ticket_id': tid, 'ticket_no': ticket.ticket_no, 'success': False, 'message': f'状态不允许：当前状态为[{ticket.status}]', 'fail_reason': f'状态不允许：当前状态为[{ticket.status}]', 'status_before': ticket.status, 'status_after': None, 'evidence': None, 'anomaly_reason': None})
                        continue
                    ticket.status = '已归档'
                    ticket.current_handler_role = None
                    add_timeline(ticket.id, '归档', current_user, old_status, '已归档', remark=extra.get('remark'))
                    msg = '归档成功'

                elif action == 'rectify':
                    if ticket.status != '待补正':
                        fail_count += 1
                        results.append({'ticket_id': tid, 'ticket_no': ticket.ticket_no, 'success': False, 'message': f'状态不允许：当前状态为[{ticket.status}]', 'fail_reason': f'状态不允许：当前状态为[{ticket.status}]', 'status_before': ticket.status, 'status_after': None, 'evidence': None, 'anomaly_reason': None})
                        continue
                    add_timeline(ticket.id, '补正', current_user, old_status, '待补正', remark=extra.get('remark'))
                    msg = '补正成功'

                success_count += 1
                results.append({
                    'ticket_id': tid,
                    'ticket_no': ticket.ticket_no,
                    'success': True,
                    'message': msg,
                    'fail_reason': None,
                    'status_before': old_status,
                    'status_after': ticket.status,
                    'evidence': evidence_urls if action in ['complete_delivery'] else None,
                    'anomaly_reason': reason if action == 'review_reject' else None
                })

            except Exception as inner_e:
                fail_count += 1
                results.append({'ticket_id': tid, 'ticket_no': '', 'success': False, 'message': f'处理异常: {str(inner_e)}', 'fail_reason': f'处理异常: {str(inner_e)}', 'status_before': None, 'status_after': None, 'evidence': None, 'anomaly_reason': None})

        db.session.flush()

        batch_result = BatchResult(
            id=batch_id,
            action=action,
            total_count=len(ticket_ids),
            success_count=success_count,
            fail_count=fail_count,
            operator_id=current_user.id,
            operator_name=current_user.name
        )
        batch_result.set_results(results)
        db.session.add(batch_result)

        db.session.commit()
        return jsonify({
            'code': 200,
            'message': '批量操作完成',
            'data': {
                'batch_id': batch_id,
                'action': action,
                'total_count': len(ticket_ids),
                'success_count': success_count,
                'fail_count': fail_count,
                'results': results
            }
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500


@tickets_bp.route('/batch-results/<batch_id>', methods=['GET'])
@token_required
def get_batch_result(current_user, batch_id):
    try:
        batch = BatchResult.query.get(batch_id)
        if not batch:
            return jsonify({'code': 404, 'message': '批量操作记录不存在', 'data': None}), 404
        return jsonify({
            'code': 200,
            'message': '获取成功',
            'data': batch.to_dict()
        }), 200
    except Exception as e:
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500
