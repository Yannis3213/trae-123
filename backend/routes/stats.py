import csv
import io
from datetime import datetime, timedelta, date
from flask import Blueprint, request, jsonify, g, make_response
from sqlalchemy import func, and_, or_
from models import db, MeetingOrder, User, MeetingOrderLog
from routes.auth import token_required

stats_bp = Blueprint('stats', __name__)


def _enrich_orders_with_warning(orders):
    for o in orders:
        o.update_warning_level()
    return orders


@stats_bp.route('/dashboard', methods=['GET'])
@token_required()
def dashboard():
    user = g.current_user

    total = MeetingOrder.query.count()

    status_counts = db.session.query(
        MeetingOrder.status, func.count(MeetingOrder.id)
    ).group_by(MeetingOrder.status).all()
    status_map = {s: c for s, c in status_counts}

    role_counts = db.session.query(
        MeetingOrder.current_handler_role, func.count(MeetingOrder.id)
    ).group_by(MeetingOrder.current_handler_role).all()
    role_map = {r: c for r, c in role_counts}

    all_orders = MeetingOrder.query.all()
    _enrich_orders_with_warning(all_orders)

    warning_counts = {'normal': 0, 'warn': 0, 'danger': 0}
    for o in all_orders:
        warning_counts[o.warning_level] = warning_counts.get(o.warning_level, 0) + 1

    exception_counts_db = db.session.query(
        MeetingOrder.exception_type, func.count(MeetingOrder.id)
    ).filter(MeetingOrder.exception_type.isnot(None)).group_by(MeetingOrder.exception_type).all()
    exception_map = {e: c for e, c in exception_counts_db}

    my_todo = 0
    if user.role == 'meeting_registrar':
        my_todo = MeetingOrder.query.filter(
            MeetingOrder.current_handler_role == 'meeting_registrar',
            MeetingOrder.status == 'exception_return'
        ).count()
    elif user.role == 'meeting_auditor':
        my_todo = MeetingOrder.query.filter(
            MeetingOrder.current_handler_role == 'meeting_auditor'
        ).count()
    elif user.role == 'group_reviewer':
        my_todo = MeetingOrder.query.filter(
            MeetingOrder.current_handler_role == 'group_reviewer',
            MeetingOrder.status != 'signed_completed'
        ).count()

    total_amount = db.session.query(
        func.coalesce(func.sum(MeetingOrder.actual_amount), 0)
    ).filter(MeetingOrder.status == 'signed_completed').scalar() or 0

    return jsonify({
        'summary': {
            'total_orders': total,
            'pending_sign_count': role_map.get('meeting_auditor', 0) + role_map.get('group_reviewer', 0),
            'exception_return_count': status_map.get('exception_return', 0),
            'completed_count': status_map.get('signed_completed', 0),
            'my_todo_count': my_todo,
            'completed_total_amount': float(total_amount)
        },
        'by_status': [
            {'key': 'pending_sign', 'label': '待签收',
             'count': sum(v for k, v in status_map.items() if k != 'signed_completed' and k != 'exception_return')},
            {'key': 'exception_return', 'label': '异常回传', 'count': status_map.get('exception_return', 0)},
            {'key': 'signed_completed', 'label': '签收完成', 'count': status_map.get('signed_completed', 0)},
        ],
        'by_current_handler': [
            {'key': 'meeting_registrar', 'label': '前厅接待（待补正）', 'count': role_map.get('meeting_registrar', 0)},
            {'key': 'meeting_auditor', 'label': '客房主管（待办理）', 'count': role_map.get('meeting_auditor', 0)},
            {'key': 'group_reviewer', 'label': '值班经理（待复核）', 'count': role_map.get('group_reviewer', 0)},
        ],
        'by_warning_level': [
            {'key': 'normal', 'label': '正常', 'count': warning_counts.get('normal', 0)},
            {'key': 'warn', 'label': '预警', 'count': warning_counts.get('warn', 0)},
            {'key': 'danger', 'label': '紧急', 'count': warning_counts.get('danger', 0)},
        ],
        'by_exception_type': [
            {'key': 'missing_material', 'label': '缺材料', 'count': exception_map.get('missing_material', 0)},
            {'key': 'overdue', 'label': '逾期', 'count': exception_map.get('overdue', 0)},
            {'key': 'returned', 'label': '退回', 'count': exception_map.get('returned', 0)},
            {'key': 'concurrency_conflict', 'label': '并发冲突', 'count': exception_map.get('concurrency_conflict', 0)},
        ]
    })


@stats_bp.route('/monthly_queue', methods=['GET'])
@token_required()
def monthly_queue():
    """酒店集团月底队列：责任人、截止时间、预警等级、会议订单状态串起来"""
    user = g.current_user
    only_my = request.args.get('only_my', 'false').lower() == 'true'

    query = MeetingOrder.query.filter(MeetingOrder.status != 'signed_completed')

    if only_my:
        if user.role == 'meeting_registrar':
            query = query.filter(
                MeetingOrder.current_handler_role == 'meeting_registrar',
                MeetingOrder.status == 'exception_return'
            )
        elif user.role == 'meeting_auditor':
            query = query.filter(MeetingOrder.current_handler_role == 'meeting_auditor')
        elif user.role == 'group_reviewer':
            query = query.filter(MeetingOrder.current_handler_role == 'group_reviewer')

    orders = query.order_by(
        MeetingOrder.deadline.asc().nullslast(),
        MeetingOrder.created_at.desc()
    ).all()
    _enrich_orders_with_warning(orders)

    warning_order = {'danger': 0, 'warn': 1, 'normal': 2}
    orders.sort(key=lambda o: (warning_order.get(o.warning_level, 3),
                               o.deadline or datetime.max))

    queue_items = []
    for o in orders:
        assignee_user = o.assignee
        if o.current_handler_role == 'meeting_registrar':
            responsible_role = '前厅接待（会议登记员）'
            responsible_name = o.creator.full_name if o.creator else '-'
        elif o.current_handler_role == 'meeting_auditor':
            responsible_role = '客房主管（会议审核主管）'
            responsible_name = assignee_user.full_name if assignee_user else '待分配'
        elif o.current_handler_role == 'group_reviewer':
            responsible_role = '值班经理（集团复核负责人）'
            responsible_name = assignee_user.full_name if assignee_user else '集团复核池'
        else:
            responsible_role = '-'
            responsible_name = '-'

        remaining = None
        if o.deadline:
            delta = o.deadline - datetime.utcnow()
            total_seconds = int(delta.total_seconds())
            if total_seconds < 0:
                remaining = f'已逾期 {-total_seconds // 3600} 小时 {-(-total_seconds % 3600) // 60} 分'
            else:
                days = total_seconds // 86400
                hours = (total_seconds % 86400) // 3600
                minutes = (total_seconds % 3600) // 60
                if days > 0:
                    remaining = f'{days}天{hours}小时'
                elif hours > 0:
                    remaining = f'{hours}小时{minutes}分'
                else:
                    remaining = f'{minutes}分钟'

        queue_items.append({
            'id': o.id,
            'order_no': o.order_no,
            'title': o.title,
            'meeting_date': o.meeting_date.isoformat() if o.meeting_date else None,
            'venue': o.venue,
            'status': o.status,
            'status_label': {
                'pending_sign': '待签收',
                'exception_return': '异常回传',
                'signed_completed': '签收完成'
            }.get(o.status, o.status),
            'current_handler_role': o.current_handler_role,
            'current_handler_label': {
                'meeting_registrar': '前厅接待（待补正）',
                'meeting_auditor': '客房主管（待办理）',
                'group_reviewer': '值班经理（待复核）'
            }.get(o.current_handler_role, o.current_handler_role),
            'responsible_role': responsible_role,
            'responsible_name': responsible_name,
            'deadline': o.deadline.isoformat() if o.deadline else None,
            'deadline_text': o.deadline.strftime('%m-%d %H:%M') if o.deadline else '-',
            'remaining': remaining,
            'warning_level': o.warning_level,
            'warning_label': {'normal': '正常', 'warn': '预警', 'danger': '紧急'}.get(o.warning_level, '正常'),
            'exception_type': o.exception_type,
            'exception_type_label': {
                'missing_material': '缺材料',
                'overdue': '逾期',
                'returned': '退回',
                'concurrency_conflict': '并发冲突'
            }.get(o.exception_type, None),
            'exception_reason': o.exception_reason,
        })

    total = len(queue_items)
    return jsonify({
        'total': total,
        'by_warning': {
            'danger': sum(1 for x in queue_items if x['warning_level'] == 'danger'),
            'warn': sum(1 for x in queue_items if x['warning_level'] == 'warn'),
            'normal': sum(1 for x in queue_items if x['warning_level'] == 'normal'),
        },
        'items': queue_items
    })


@stats_bp.route('/export', methods=['GET'])
@token_required()
def export_csv():
    """月底集中处理会议订单导出"""
    status = request.args.get('status', '').strip()
    include_completed = request.args.get('include_completed', 'true').lower() == 'true'

    query = MeetingOrder.query
    if status:
        query = query.filter(MeetingOrder.status == status)
    if not include_completed:
        query = query.filter(MeetingOrder.status != 'signed_completed')

    orders = query.order_by(MeetingOrder.created_at.desc()).all()
    _enrich_orders_with_warning(orders)

    buf = io.StringIO()
    buf.write('\ufeff')
    writer = csv.writer(buf)
    writer.writerow([
        '订单号', '会议标题', '会议类型', '主办部门', '联系人',
        '会议日期', '时间', '场地', '预计人数',
        '预算金额', '实际金额', '结算状态',
        '状态', '当前处理环节', '责任人',
        '截止时间', '预警等级', '异常类型', '异常原因',
        '创建时间', '更新时间'
    ])
    for o in orders:
        assignee_name = '-'
        if o.current_handler_role == 'meeting_registrar':
            assignee_name = o.creator.full_name if o.creator else '-'
        elif o.current_handler_role == 'meeting_auditor':
            assignee_name = o.assignee.full_name if o.assignee else '待分配'
        elif o.current_handler_role == 'group_reviewer':
            assignee_name = o.assignee.full_name if o.assignee else '集团复核池'

        writer.writerow([
            o.order_no, o.title or '', o.meeting_type or '',
            o.host_department or '', o.host_contact or '',
            o.meeting_date.isoformat() if o.meeting_date else '',
            f'{o.start_time or ""}-{o.end_time or ""}',
            o.venue or '', o.expected_attendees or '',
            f'{o.budget_amount:.2f}', f'{o.actual_amount:.2f}',
            o.settlement_status or '',
            {'pending_sign': '待签收', 'exception_return': '异常回传', 'signed_completed': '签收完成'}.get(o.status, o.status),
            {'meeting_registrar': '前厅接待（补正）', 'meeting_auditor': '客房主管（办理）', 'group_reviewer': '值班经理（复核）'}.get(o.current_handler_role, ''),
            assignee_name,
            o.deadline.strftime('%Y-%m-%d %H:%M') if o.deadline else '',
            {'normal': '正常', 'warn': '预警', 'danger': '紧急'}.get(o.warning_level, ''),
            {'missing_material': '缺材料', 'overdue': '逾期', 'returned': '退回', 'concurrency_conflict': '并发冲突'}.get(o.exception_type or '', ''),
            (o.exception_reason or '').replace('\n', '; '),
            o.created_at.strftime('%Y-%m-%d %H:%M') if o.created_at else '',
            o.updated_at.strftime('%Y-%m-%d %H:%M') if o.updated_at else '',
        ])

    output = buf.getvalue()
    filename = f"会议订单月底集中处理_{date.today().isoformat()}.csv"
    response = make_response(output)
    response.headers['Content-Type'] = 'text/csv; charset=utf-8'
    response.headers['Content-Disposition'] = f'attachment; filename="{filename}"'
    return response
