import time
import uuid
from datetime import datetime
from starlette.responses import JSONResponse
from starlette.requests import Request

from database import get_db
from routes.auth import get_current_user

STATUS_MAP = {
    'pending_submit': '待提交',
    'pending_audit': '待审核',
    'returned': '已退回',
    'resubmitted': '重新提交',
    'processing': '办理中',
    'pending_archive': '待归档',
    'archived': '已归档',
}

COMPLAINT_TYPE_MAP = {
    'service': '服务质量',
    'safety': '安全问题',
    'attitude': '服务态度',
    'clean': '环境卫生',
    'other': '其他',
}

WARNING_LEVEL_MAP = {
    'normal': '普通',
    'high': '高',
    'urgent': '紧急',
}

FIELD_LABEL_MAP = {
    'passenger_name': '乘客姓名', 'passenger_phone': '乘客电话',
    'bus_line': '公交线路', 'complaint_type': '投诉类型',
    'complaint_content': '投诉内容', 'responsible_person': '责任人',
    'deadline': '截止时间', 'warning_level': '预警等级',
    'responsibility_determination': '责任认定',
    'responsibility_person': '责任人',
    'reply_content': '回复内容',
    'archive_remark': '归档意见',
}

def row_to_dict(row):
    d = dict(row)
    d['status_label'] = STATUS_MAP.get(d['status'], d['status'])
    d['complaint_type_label'] = COMPLAINT_TYPE_MAP.get(d['complaint_type'], d['complaint_type'])
    d['warning_level_label'] = WARNING_LEVEL_MAP.get(d['warning_level'], d['warning_level'])
    return d

def add_audit(conn, ticket_id, action, operator, operator_role, old_status, new_status, remark=''):
    cursor = conn.cursor()
    cursor.execute(
        """INSERT INTO audit_trails 
        (ticket_id, action, operator, operator_role, old_status, new_status, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (ticket_id, action, operator, operator_role, old_status, new_status, remark)
    )
    return cursor.lastrowid

def add_supplement_detail(conn, ticket_id, audit_id, field_name, old_value, new_value, operator, operator_role):
    cursor = conn.cursor()
    field_label = FIELD_LABEL_MAP.get(field_name, field_name)
    cursor.execute(
        """INSERT INTO supplement_details 
        (ticket_id, audit_id, field_name, field_label, old_value, new_value, operator, operator_role)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (ticket_id, audit_id, field_name, field_label, str(old_value or ''), str(new_value or ''), operator, operator_role)
    )

def calculate_overdue(deadline_str, today=None):
    if not deadline_str:
        return None
    if today is None:
        today = datetime.now().date()
    try:
        deadline = datetime.strptime(deadline_str, '%Y-%m-%d').date()
        days_diff = (today - deadline).days
        if days_diff > 0:
            level = 'urgent' if days_diff >= 7 else ('high' if days_diff >= 3 else 'normal')
            return {
                'is_overdue': True,
                'days_overdue': days_diff,
                'warning_level': level,
                'warning_message': f'处理截止日期已逾期 {days_diff} 天，请尽快处理',
            }
        elif days_diff == 0:
            return {
                'is_overdue': False,
                'days_overdue': 0,
                'warning_level': 'high',
                'warning_message': '今天是处理截止日期，请尽快处理',
            }
        elif days_diff >= -2:
            return {
                'is_overdue': False,
                'days_overdue': 0,
                'warning_level': 'normal',
                'warning_message': f'还有 {-days_diff} 天到处理截止日期',
            }
        return None
    except Exception:
        return None

def get_ticket_warnings(conn, ticket_id, ticket):
    today = datetime.now().date()
    overdue = calculate_overdue(ticket.get('deadline'), today)
    warnings = []
    
    if overdue:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM warning_states WHERE ticket_id = ? AND warning_type = 'deadline' ORDER BY id DESC LIMIT 1",
            (ticket_id,)
        )
        existing = cursor.fetchone()
        
        if not existing or (overdue['is_overdue'] and (not existing['is_overdue'] or existing['days_overdue'] != overdue['days_overdue'])):
            cursor.execute(
                """INSERT INTO warning_states 
                (ticket_id, warning_type, warning_level, warning_message, is_overdue, days_overdue)
                VALUES (?, ?, ?, ?, ?, ?)""",
                (ticket_id, 'deadline', overdue['warning_level'], overdue['warning_message'],
                 1 if overdue['is_overdue'] else 0, overdue.get('days_overdue', 0))
            )
            conn.commit()
        
        cursor.execute(
            "SELECT * FROM warning_states WHERE ticket_id = ? ORDER BY id DESC",
            (ticket_id,)
        )
        rows = cursor.fetchall()
        for r in rows:
            d = dict(r)
            d['warning_level_label'] = WARNING_LEVEL_MAP.get(d['warning_level'], d['warning_level'])
            warnings.append(d)
    
    return warnings

async def list_tickets(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    params = request.query_params
    status = params.get('status', '')
    keyword = params.get('keyword', '')
    bus_line = params.get('bus_line', '')
    warning_level = params.get('warning_level', '')
    page = int(params.get('page', 1))
    page_size = int(params.get('page_size', 20))

    where_clauses = []
    params_list = []

    if status:
        where_clauses.append("status = ?")
        params_list.append(status)

    if keyword:
        where_clauses.append("(ticket_no LIKE ? OR passenger_name LIKE ? OR complaint_content LIKE ?)")
        kw = f'%{keyword}%'
        params_list.extend([kw, kw, kw])

    if bus_line:
        where_clauses.append("bus_line = ?")
        params_list.append(bus_line)

    if warning_level:
        where_clauses.append("warning_level = ?")
        params_list.append(warning_level)

    where_sql = ''
    if where_clauses:
        where_sql = 'WHERE ' + ' AND '.join(where_clauses)

    with get_db() as conn:
        cursor = conn.cursor()
        
        cursor.execute(f"SELECT COUNT(*) as cnt FROM complaint_tickets {where_sql}", params_list)
        total = cursor.fetchone()['cnt']

        offset = (page - 1) * page_size
        cursor.execute(
            f"SELECT * FROM complaint_tickets {where_sql} ORDER BY created_at DESC LIMIT ? OFFSET ?",
            params_list + [page_size, offset]
        )
        rows = cursor.fetchall()

    tickets = [row_to_dict(r) for r in rows]

    return JSONResponse({
        'tickets': tickets,
        'total': total,
        'page': page,
        'page_size': page_size,
    })

async def get_ticket(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (ticket_id,))
        row = cursor.fetchone()

    if not row:
        return JSONResponse({'error': '投诉工单不存在'}, status_code=404)

    ticket = row_to_dict(row)
    ticket['allowed_actions'] = get_allowed_actions(ticket['status'], user['role'])
    ticket['supplement_fields'] = get_supplement_fields(ticket['status'], user['role'])

    with get_db() as conn:
        ticket['warnings'] = get_ticket_warnings(conn, ticket_id, ticket)

    return JSONResponse({'ticket': ticket})

def get_allowed_actions(status, role):
    actions = []
    if role == 'registrar':
        if status in ['pending_submit', 'returned', 'resubmitted']:
            actions.append('edit')
        if status in ['pending_submit', 'resubmitted']:
            actions.append('submit')
        if status == 'returned':
            actions.append('resubmit')
    elif role == 'auditor':
        if status in ['pending_audit', 'resubmitted']:
            actions.append('audit_pass')
            actions.append('return')
        if status == 'processing':
            actions.append('process')
            actions.append('submit_archive')
    elif role == 'reviewer':
        if status == 'pending_archive':
            actions.append('archive')
    return actions

def get_supplement_fields(status, role):
    fields = []
    if role == 'registrar':
        if status in ['pending_submit', 'returned', 'resubmitted']:
            fields.extend(['passenger_name', 'passenger_phone', 'bus_line',
                           'complaint_type', 'complaint_content',
                           'responsible_person', 'deadline', 'warning_level',
                           'responsibility_determination', 'responsibility_person'])
    elif role == 'auditor':
        if status in ['pending_audit', 'resubmitted', 'processing']:
            fields.extend(['responsibility_determination', 'responsibility_person',
                           'reply_content'])
    elif role == 'reviewer':
        if status == 'pending_archive':
            fields.extend(['archive_remark'])
    return fields

async def create_ticket(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    if user['role'] != 'registrar':
        return JSONResponse({'error': '只有投诉登记员可以创建工单'}, status_code=403)

    body = await request.json()
    
    required = ['passenger_name', 'passenger_phone', 'bus_line', 'complaint_type', 'complaint_content']
    for field in required:
        if not body.get(field):
            return JSONResponse({'error': f'{field} 不能为空'}, status_code=400)

    with get_db() as conn:
        cursor = conn.cursor()
        
        cursor.execute("SELECT MAX(id) as max_id FROM complaint_tickets")
        max_id = cursor.fetchone()['max_id'] or 0
        ticket_no = f'TS{time.strftime("%Y%m")}{max_id + 1:03d}'

        cursor.execute(
            """INSERT INTO complaint_tickets
            (ticket_no, passenger_name, passenger_phone, bus_line, complaint_type,
             complaint_content, responsible_person, deadline, warning_level, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                ticket_no,
                body['passenger_name'],
                body['passenger_phone'],
                body['bus_line'],
                body['complaint_type'],
                body['complaint_content'],
                body.get('responsible_person', ''),
                body.get('deadline', ''),
                body.get('warning_level', 'normal'),
                user['username'],
            )
        )
        
        ticket_id = cursor.lastrowid
        add_audit(conn, ticket_id, 'create', user['username'], user['role_label'],
                  None, 'pending_submit', '创建投诉工单')

    return JSONResponse({'ticket_id': ticket_id, 'ticket_no': ticket_no, 'message': '创建成功'})

async def update_ticket(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']
    body = await request.json()

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (ticket_id,))
        ticket = cursor.fetchone()

    if not ticket:
        return JSONResponse({'error': '投诉工单不存在'}, status_code=404)

    allowed = get_allowed_actions(ticket['status'], user['role'])
    if 'edit' not in allowed:
        return JSONResponse({'error': '当前状态或身份不允许编辑'}, status_code=403)

    supplement_fields = get_supplement_fields(ticket['status'], user['role'])

    with get_db() as conn:
        cursor = conn.cursor()
        
        update_fields = []
        update_values = []
        changed_desc = []
        
        for field in supplement_fields:
            if field in body:
                old_val = ticket[field] or ''
                new_val = body[field] or ''
                if old_val != new_val:
                    update_fields.append(f'{field} = ?')
                    update_values.append(body[field])
                    field_label = {
                        'passenger_name': '乘客姓名', 'passenger_phone': '乘客电话',
                        'bus_line': '公交线路', 'complaint_type': '投诉类型',
                        'complaint_content': '投诉内容', 'responsible_person': '责任人',
                        'deadline': '截止时间', 'warning_level': '预警等级',
                        'responsibility_determination': '责任认定',
                        'responsibility_person': '责任人',
                        'reply_content': '回复内容',
                        'archive_remark': '归档意见',
                    }.get(field, field)
                    changed_desc.append(field_label)
        
        if update_fields:
            update_fields.append('updated_at = CURRENT_TIMESTAMP')
            update_values.append(ticket_id)
            
            cursor.execute(
                f"UPDATE complaint_tickets SET {', '.join(update_fields)} WHERE id = ?",
                update_values
            )
            
            desc = '、'.join(changed_desc)
            add_audit(conn, ticket_id, 'update', user['username'], user['role_label'],
                      ticket['status'], ticket['status'], f'编辑投诉工单信息：{desc}')

    return JSONResponse({'message': '更新成功'})

async def supplement_ticket(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']
    body = await request.json()

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (ticket_id,))
        ticket = cursor.fetchone()

    if not ticket:
        return JSONResponse({'error': '投诉工单不存在'}, status_code=404)

    supplement_fields = get_supplement_fields(ticket['status'], user['role'])
    if not supplement_fields:
        return JSONResponse({'error': '当前身份不允许补正此工单'}, status_code=403)

    with get_db() as conn:
        cursor = conn.cursor()
        
        update_fields = []
        update_values = []
        changed_desc = []
        changed_details = []
        
        for field in supplement_fields:
            if field in body:
                old_val = ticket[field] or ''
                new_val = body[field] or ''
                if old_val != new_val:
                    update_fields.append(f'{field} = ?')
                    update_values.append(body[field])
                    field_label = FIELD_LABEL_MAP.get(field, field)
                    changed_desc.append(field_label)
                    changed_details.append({
                        'field_name': field,
                        'field_label': field_label,
                        'old_value': old_val,
                        'new_value': new_val,
                    })
        
        if not update_fields:
            return JSONResponse({'error': '没有需要补正的字段'}, status_code=400)

        update_fields.append('updated_at = CURRENT_TIMESTAMP')
        update_values.append(ticket_id)
        
        cursor.execute(
            f"UPDATE complaint_tickets SET {', '.join(update_fields)} WHERE id = ?",
            update_values
        )
        
        desc = '、'.join(changed_desc)
        audit_id = add_audit(conn, ticket_id, 'supplement', user['username'], user['role_label'],
                  ticket['status'], ticket['status'], f'补正投诉工单（{desc}），状态停在原队列')
        
        for detail in changed_details:
            add_supplement_detail(
                conn, ticket_id, audit_id,
                detail['field_name'], detail['old_value'], detail['new_value'],
                user['username'], user['role_label']
            )

    return JSONResponse({
        'message': '补正成功，投诉工单状态停在原队列',
        'status': ticket['status'],
        'status_label': STATUS_MAP.get(ticket['status'], ticket['status']),
        'changed_fields': changed_desc,
        'changed_details': changed_details,
    })

async def submit_ticket(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (ticket_id,))
        ticket = cursor.fetchone()

    if not ticket:
        return JSONResponse({'error': '投诉工单不存在'}, status_code=404)

    allowed = get_allowed_actions(ticket['status'], user['role'])
    if 'submit' not in allowed:
        return JSONResponse({'error': '当前状态或身份不允许提交'}, status_code=403)

    with get_db() as conn:
        cursor = conn.cursor()
        old_status = ticket['status']
        new_status = 'pending_audit'
        
        cursor.execute(
            "UPDATE complaint_tickets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (new_status, ticket_id)
        )
        
        add_audit(conn, ticket_id, 'submit', user['username'], user['role_label'],
                  old_status, new_status, '提交审核')

    return JSONResponse({'message': '提交成功', 'new_status': new_status})

async def return_ticket(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']
    body = await request.json()
    reason = body.get('reason', '')

    if not reason:
        return JSONResponse({'error': '退回原因不能为空'}, status_code=400)

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (ticket_id,))
        ticket = cursor.fetchone()

    if not ticket:
        return JSONResponse({'error': '投诉工单不存在'}, status_code=404)

    allowed = get_allowed_actions(ticket['status'], user['role'])
    if 'return' not in allowed:
        return JSONResponse({'error': '当前状态或身份不允许退回'}, status_code=403)

    with get_db() as conn:
        cursor = conn.cursor()
        old_status = ticket['status']
        new_status = 'returned'
        
        cursor.execute(
            "UPDATE complaint_tickets SET status = ?, is_returned = 1, return_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (new_status, reason, ticket_id)
        )
        
        add_audit(conn, ticket_id, 'return', user['username'], user['role_label'],
                  old_status, new_status, f'退回补正：{reason}')

    return JSONResponse({'message': '退回成功', 'new_status': new_status})

async def resubmit_ticket(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (ticket_id,))
        ticket = cursor.fetchone()

    if not ticket:
        return JSONResponse({'error': '投诉工单不存在'}, status_code=404)

    allowed = get_allowed_actions(ticket['status'], user['role'])
    if 'resubmit' not in allowed:
        return JSONResponse({'error': '当前状态或身份不允许重新提交'}, status_code=403)

    with get_db() as conn:
        cursor = conn.cursor()
        old_status = ticket['status']
        new_status = 'resubmitted'
        new_count = (ticket['resubmit_count'] or 0) + 1
        
        cursor.execute(
            "UPDATE complaint_tickets SET status = ?, resubmit_count = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (new_status, new_count, ticket_id)
        )
        
        add_audit(conn, ticket_id, 'resubmit', user['username'], user['role_label'],
                  old_status, new_status, '重新提交')

    return JSONResponse({'message': '重新提交成功', 'new_status': new_status})

async def audit_pass_ticket(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (ticket_id,))
        ticket = cursor.fetchone()

    if not ticket:
        return JSONResponse({'error': '投诉工单不存在'}, status_code=404)

    allowed = get_allowed_actions(ticket['status'], user['role'])
    if 'audit_pass' not in allowed:
        return JSONResponse({'error': '当前状态或身份不允许审核通过'}, status_code=403)

    if not ticket['responsibility_determination'] or not ticket['responsibility_person']:
        return JSONResponse({'error': '责任认定信息不齐，无法审核通过，请先补充责任认定和责任人'}, status_code=400)

    with get_db() as conn:
        cursor = conn.cursor()
        old_status = ticket['status']
        new_status = 'processing'
        
        cursor.execute(
            "UPDATE complaint_tickets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (new_status, ticket_id)
        )
        
        add_audit(conn, ticket_id, 'audit_pass', user['username'], user['role_label'],
                  old_status, new_status, '审核通过，进入办理')

    return JSONResponse({'message': '审核通过', 'new_status': new_status})

async def process_ticket(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']
    body = await request.json()

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (ticket_id,))
        ticket = cursor.fetchone()

    if not ticket:
        return JSONResponse({'error': '投诉工单不存在'}, status_code=404)

    allowed = get_allowed_actions(ticket['status'], user['role'])
    if 'process' not in allowed:
        return JSONResponse({'error': '当前状态或身份不允许办理'}, status_code=403)

    with get_db() as conn:
        cursor = conn.cursor()
        
        update_fields = []
        update_values = []
        
        if 'responsibility_determination' in body:
            update_fields.append('responsibility_determination = ?')
            update_values.append(body['responsibility_determination'])
        if 'responsibility_person' in body:
            update_fields.append('responsibility_person = ?')
            update_values.append(body['responsibility_person'])
        if 'reply_content' in body:
            update_fields.append('reply_content = ?')
            update_values.append(body['reply_content'])
            update_fields.append('reply_time = CURRENT_TIMESTAMP')
        
        if update_fields:
            update_fields.append('updated_at = CURRENT_TIMESTAMP')
            update_values.append(ticket_id)
            
            cursor.execute(
                f"UPDATE complaint_tickets SET {', '.join(update_fields)} WHERE id = ?",
                update_values
            )
            
            add_audit(conn, ticket_id, 'process', user['username'], user['role_label'],
                      ticket['status'], ticket['status'], '更新办理信息')

    return JSONResponse({'message': '办理信息更新成功'})

async def submit_archive(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (ticket_id,))
        ticket = cursor.fetchone()

    if not ticket:
        return JSONResponse({'error': '投诉工单不存在'}, status_code=404)

    allowed = get_allowed_actions(ticket['status'], user['role'])
    if 'submit_archive' not in allowed:
        return JSONResponse({'error': '当前状态或身份不允许提交归档'}, status_code=403)

    if not ticket['reply_content']:
        return JSONResponse({'error': '回复归档信息不齐，无法提交归档，请先补充回复内容'}, status_code=400)

    if not ticket['responsibility_determination'] or not ticket['responsibility_person']:
        return JSONResponse({'error': '责任认定信息不齐，无法提交归档'}, status_code=400)

    with get_db() as conn:
        cursor = conn.cursor()
        old_status = ticket['status']
        new_status = 'pending_archive'
        
        cursor.execute(
            "UPDATE complaint_tickets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (new_status, ticket_id)
        )
        
        add_audit(conn, ticket_id, 'submit_archive', user['username'], user['role_label'],
                  old_status, new_status, '提交归档')

    return JSONResponse({'message': '提交归档成功', 'new_status': new_status})

async def archive_ticket(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']
    body = await request.json()
    archive_remark = body.get('archive_remark', '')

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (ticket_id,))
        ticket = cursor.fetchone()

    if not ticket:
        return JSONResponse({'error': '投诉工单不存在'}, status_code=404)

    allowed = get_allowed_actions(ticket['status'], user['role'])
    if 'archive' not in allowed:
        return JSONResponse({'error': '当前状态或身份不允许归档'}, status_code=403)

    if not ticket['reply_content'] or not ticket['responsibility_determination']:
        return JSONResponse({'error': '回复归档信息不齐，无法归档'}, status_code=400)

    with get_db() as conn:
        cursor = conn.cursor()
        old_status = ticket['status']
        new_status = 'archived'
        
        cursor.execute(
            """UPDATE complaint_tickets 
            SET status = ?, archive_remark = ?, archive_time = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP 
            WHERE id = ?""",
            (new_status, archive_remark, ticket_id)
        )
        
        add_audit(conn, ticket_id, 'archive', user['username'], user['role_label'],
                  old_status, new_status, f'归档完成：{archive_remark}')

    return JSONResponse({'message': '归档成功', 'new_status': new_status})

async def batch_submit(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    if user['role'] != 'registrar':
        return JSONResponse({'error': '只有投诉登记员可以批量提交'}, status_code=403)

    body = await request.json()
    ticket_ids = body.get('ticket_ids', [])

    if not ticket_ids:
        return JSONResponse({'error': '请选择要提交的工单'}, status_code=400)

    batch_id = str(uuid.uuid4())[:8]
    success = []
    failed = []

    with get_db() as conn:
        cursor = conn.cursor()
        
        for tid in ticket_ids:
            cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (tid,))
            ticket = cursor.fetchone()
            
            if not ticket:
                failed.append({'id': tid, 'ticket_no': '', 'old_status': '', 'new_status': '', 'reason': '工单不存在'})
                cursor.execute(
                    """INSERT INTO batch_operations
                    (batch_id, operation_type, ticket_id, ticket_no, old_status, new_status, success, fail_reason, operator, operator_role)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (batch_id, 'submit', tid, '', '', '', 0, '工单不存在', user['username'], user['role_label'])
                )
                continue
            
            if ticket['status'] not in ['pending_submit', 'resubmitted']:
                reason = f'当前状态为{STATUS_MAP.get(ticket["status"], ticket["status"])}，不允许提交'
                failed.append({
                    'id': tid, 'ticket_no': ticket['ticket_no'],
                    'old_status': ticket['status'], 'new_status': ticket['status'],
                    'reason': reason
                })
                cursor.execute(
                    """INSERT INTO batch_operations
                    (batch_id, operation_type, ticket_id, ticket_no, old_status, new_status, success, fail_reason, operator, operator_role)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (batch_id, 'submit', tid, ticket['ticket_no'], ticket['status'], ticket['status'], 0, reason, user['username'], user['role_label'])
                )
                continue
            
            old_status = ticket['status']
            new_status = 'pending_audit'
            
            cursor.execute(
                "UPDATE complaint_tickets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (new_status, tid)
            )
            
            add_audit(conn, tid, 'batch_submit', user['username'], user['role_label'],
                      old_status, new_status, '批量提交审核')
            
            cursor.execute(
                """INSERT INTO batch_operations
                (batch_id, operation_type, ticket_id, ticket_no, old_status, new_status, success, fail_reason, operator, operator_role)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (batch_id, 'submit', tid, ticket['ticket_no'], old_status, new_status, 1, '', user['username'], user['role_label'])
            )
            
            success.append({
                'id': tid, 'ticket_no': ticket['ticket_no'],
                'old_status': old_status, 'new_status': new_status,
                'reason': ''
            })

    return JSONResponse({
        'batch_id': batch_id,
        'success_count': len(success),
        'failed_count': len(failed),
        'success': success,
        'failed': failed,
    })

async def batch_return(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    if user['role'] != 'auditor':
        return JSONResponse({'error': '只有投诉审核主管可以批量退回'}, status_code=403)

    body = await request.json()
    ticket_ids = body.get('ticket_ids', [])
    reason = body.get('reason', '')

    if not ticket_ids:
        return JSONResponse({'error': '请选择要退回的工单'}, status_code=400)

    if not reason:
        return JSONResponse({'error': '退回原因不能为空'}, status_code=400)

    batch_id = str(uuid.uuid4())[:8]
    success = []
    failed = []

    with get_db() as conn:
        cursor = conn.cursor()
        
        for tid in ticket_ids:
            cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (tid,))
            ticket = cursor.fetchone()
            
            if not ticket:
                failed.append({'id': tid, 'ticket_no': '', 'old_status': '', 'new_status': '', 'reason': '工单不存在'})
                cursor.execute(
                    """INSERT INTO batch_operations
                    (batch_id, operation_type, ticket_id, ticket_no, old_status, new_status, success, fail_reason, operator, operator_role)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (batch_id, 'return', tid, '', '', '', 0, '工单不存在', user['username'], user['role_label'])
                )
                continue
            
            if ticket['status'] not in ['pending_audit', 'resubmitted']:
                fail_reason = f'当前状态为{STATUS_MAP.get(ticket["status"], ticket["status"])}，不允许退回'
                failed.append({
                    'id': tid, 'ticket_no': ticket['ticket_no'],
                    'old_status': ticket['status'], 'new_status': ticket['status'],
                    'reason': fail_reason
                })
                cursor.execute(
                    """INSERT INTO batch_operations
                    (batch_id, operation_type, ticket_id, ticket_no, old_status, new_status, success, fail_reason, operator, operator_role)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (batch_id, 'return', tid, ticket['ticket_no'], ticket['status'], ticket['status'], 0, fail_reason, user['username'], user['role_label'])
                )
                continue
            
            old_status = ticket['status']
            new_status = 'returned'
            
            cursor.execute(
                "UPDATE complaint_tickets SET status = ?, is_returned = 1, return_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (new_status, reason, tid)
            )
            
            add_audit(conn, tid, 'batch_return', user['username'], user['role_label'],
                      old_status, new_status, f'批量退回补正：{reason}')
            
            cursor.execute(
                """INSERT INTO batch_operations
                (batch_id, operation_type, ticket_id, ticket_no, old_status, new_status, success, fail_reason, operator, operator_role)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (batch_id, 'return', tid, ticket['ticket_no'], old_status, new_status, 1, '', user['username'], user['role_label'])
            )
            
            success.append({
                'id': tid, 'ticket_no': ticket['ticket_no'],
                'old_status': old_status, 'new_status': new_status,
                'reason': ''
            })

    return JSONResponse({
        'batch_id': batch_id,
        'success_count': len(success),
        'failed_count': len(failed),
        'success': success,
        'failed': failed,
    })

async def get_batch_detail(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    batch_id = request.query_params.get('batch_id', '')
    if not batch_id:
        return JSONResponse({'error': '缺少 batch_id'}, status_code=400)

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM batch_operations WHERE batch_id = ? ORDER BY id",
            (batch_id,)
        )
        rows = cursor.fetchall()

    details = []
    for r in rows:
        d = dict(r)
        d['old_status_label'] = STATUS_MAP.get(d['old_status'], d['old_status'])
        d['new_status_label'] = STATUS_MAP.get(d['new_status'], d['new_status'])
        details.append(d)

    return JSONResponse({'details': details})

async def get_ticket_audits(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM audit_trails WHERE ticket_id = ? ORDER BY created_at DESC",
            (ticket_id,)
        )
        rows = cursor.fetchall()

    audits = []
    for r in rows:
        d = dict(r)
        d['old_status_label'] = STATUS_MAP.get(d.get('old_status'), d.get('old_status'))
        d['new_status_label'] = STATUS_MAP.get(d.get('new_status'), d.get('new_status'))
        audits.append(d)

    return JSONResponse({'audits': audits})

async def get_supplement_details(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM supplement_details WHERE ticket_id = ? ORDER BY id DESC",
            (ticket_id,)
        )
        rows = cursor.fetchall()

    details = []
    for r in rows:
        d = dict(r)
        details.append(d)

    return JSONResponse({'details': details})

async def get_ticket_warnings_api(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (ticket_id,))
        ticket = cursor.fetchone()

    if not ticket:
        return JSONResponse({'error': '投诉工单不存在'}, status_code=404)

    with get_db() as conn:
        warnings = get_ticket_warnings(conn, ticket_id, dict(ticket))

    return JSONResponse({'warnings': warnings})

async def get_ticket_batches(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    ticket_id = request.path_params['ticket_id']

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM complaint_tickets WHERE id = ?", (ticket_id,))
        ticket = cursor.fetchone()

    if not ticket:
        return JSONResponse({'error': '投诉工单不存在'}, status_code=404)

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """SELECT DISTINCT batch_id, operation_type, operator, operator_role,
               MIN(created_at) as batch_time,
               COUNT(*) as total_count,
               SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as success_count,
               SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) as failed_count
            FROM batch_operations
            WHERE ticket_id = ?
            GROUP BY batch_id
            ORDER BY batch_time DESC""",
            (ticket_id,)
        )
        batch_rows = cursor.fetchall()

        batches = []
        for br in batch_rows:
            batch_id = br['batch_id']
            d = dict(br)
            d['operation_type_label'] = '批量提交' if d['operation_type'] == 'submit' else '批量退回'

            cursor.execute(
                "SELECT * FROM batch_operations WHERE batch_id = ? ORDER BY id",
                (batch_id,)
            )
            detail_rows = cursor.fetchall()
            details = []
            for dr in detail_rows:
                dd = dict(dr)
                dd['old_status_label'] = STATUS_MAP.get(dd['old_status'], dd['old_status'])
                dd['new_status_label'] = STATUS_MAP.get(dd['new_status'], dd['new_status'])

                sd_cursor = conn.cursor()
                sd_cursor.execute(
                    "SELECT * FROM supplement_details WHERE ticket_id = ? ORDER BY id DESC",
                    (dd['ticket_id'],)
                )
                dd['supplement_details'] = [dict(s) for s in sd_cursor.fetchall()]

                w_cursor = conn.cursor()
                w_cursor.execute(
                    "SELECT * FROM warning_states WHERE ticket_id = ? AND resolved_at IS NULL ORDER BY id DESC LIMIT 1",
                    (dd['ticket_id'],)
                )
                wr = w_cursor.fetchone()
                dd['latest_warning'] = dict(wr) if wr else None
                if dd['latest_warning']:
                    dd['latest_warning']['warning_level_label'] = WARNING_LEVEL_MAP.get(
                        dd['latest_warning']['warning_level'], dd['latest_warning']['warning_level']
                    )

                details.append(dd)

            d['details'] = details
            batches.append(d)

    return JSONResponse({
        'ticket_id': ticket_id,
        'ticket_no': ticket['ticket_no'],
        'batches': batches,
    })

async def get_batch_audit(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    batch_id = request.query_params.get('batch_id', '')
    if not batch_id:
        return JSONResponse({'error': '缺少 batch_id'}, status_code=400)

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM batch_operations WHERE batch_id = ? ORDER BY id",
            (batch_id,)
        )
        rows = cursor.fetchall()

    if not rows:
        return JSONResponse({'error': '批次不存在'}, status_code=404)

    details = []
    success_count = 0
    failed_count = 0
    operator = ''
    operator_role = ''
    operation_type = ''
    created_at = ''

    for r in rows:
        d = dict(r)
        d['old_status_label'] = STATUS_MAP.get(d['old_status'], d['old_status'])
        d['new_status_label'] = STATUS_MAP.get(d['new_status'], d['new_status'])
        
        cursor = None
        with get_db() as conn2:
            cursor = conn2.cursor()
            cursor.execute(
                "SELECT * FROM supplement_details WHERE ticket_id = ? ORDER BY id DESC",
                (d['ticket_id'],)
            )
            supp_rows = cursor.fetchall()
            d['supplement_details'] = [dict(s) for s in supp_rows]
            
            cursor.execute(
                "SELECT * FROM warning_states WHERE ticket_id = ? ORDER BY id DESC LIMIT 1",
                (d['ticket_id'],)
            )
            warn_row = cursor.fetchone()
            if warn_row:
                d['latest_warning'] = dict(warn_row)
            else:
                d['latest_warning'] = None
        
        details.append(d)
        
        if d['success']:
            success_count += 1
        else:
            failed_count += 1
        
        if not operator:
            operator = d['operator']
            operator_role = d['operator_role']
            operation_type = d['operation_type']
            created_at = d['created_at']

    audit_stats = {
        'batch_id': batch_id,
        'operation_type': operation_type,
        'operation_type_label': '批量提交' if operation_type == 'submit' else '批量退回',
        'operator': operator,
        'operator_role': operator_role,
        'created_at': created_at,
        'total_count': len(details),
        'success_count': success_count,
        'failed_count': failed_count,
    }

    return JSONResponse({
        'audit': audit_stats,
        'details': details,
    })

async def get_statistics(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({'error': '未登录'}, status_code=401)

    with get_db() as conn:
        cursor = conn.cursor()
        
        cursor.execute("SELECT status, COUNT(*) as cnt FROM complaint_tickets GROUP BY status")
        status_counts = {r['status']: r['cnt'] for r in cursor.fetchall()}
        
        cursor.execute("SELECT warning_level, COUNT(*) as cnt FROM complaint_tickets GROUP BY warning_level")
        level_counts = {r['warning_level']: r['cnt'] for r in cursor.fetchall()}
        
        cursor.execute("SELECT bus_line, COUNT(*) as cnt FROM complaint_tickets GROUP BY bus_line ORDER BY cnt DESC LIMIT 10")
        line_counts = [dict(r) for r in cursor.fetchall()]

    stats = {
        'total': sum(status_counts.values()),
        'by_status': {
            'pending_submit': status_counts.get('pending_submit', 0),
            'pending_audit': status_counts.get('pending_audit', 0),
            'returned': status_counts.get('returned', 0),
            'resubmitted': status_counts.get('resubmitted', 0),
            'processing': status_counts.get('processing', 0),
            'pending_archive': status_counts.get('pending_archive', 0),
            'archived': status_counts.get('archived', 0),
        },
        'by_status_label': {
            '待提交': status_counts.get('pending_submit', 0),
            '已退回': status_counts.get('returned', 0),
            '重新提交': status_counts.get('resubmitted', 0),
            '待审核': status_counts.get('pending_audit', 0),
            '办理中': status_counts.get('processing', 0),
            '待归档': status_counts.get('pending_archive', 0),
            '已归档': status_counts.get('archived', 0),
        },
        'by_warning_level': {
            'normal': level_counts.get('normal', 0),
            'high': level_counts.get('high', 0),
            'urgent': level_counts.get('urgent', 0),
        },
        'by_bus_line': line_counts,
    }

    return JSONResponse({'statistics': stats})
