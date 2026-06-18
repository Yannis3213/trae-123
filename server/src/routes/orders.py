import uuid
from flask import Blueprint, request, jsonify, g
from src.database import get_db
from src.auth import login_required, role_required

bp = Blueprint('orders', __name__)

BUSINESS_NAMES = {
    'inspection': '来料检验',
    'defect': '不良判定',
    'registration': '来料检验单登记'
}

STATUS_NAMES = {
    'pending': '待审核',
    'approved': '审核通过',
    'synced': '已同步',
    'returned': '已退回'
}

ROLE_NAMES = {
    'planner': '生产计划员',
    'director': '车间主任',
    'manager': '厂务经理'
}

RESULT_NAMES = {
    'qualified': '合格',
    'unqualified': '不合格',
    'partial': '部分合格'
}

DEFECT_NAMES = {
    'confirmed': '确认不良',
    'excluded': '排除不良',
    'pending': '待判定'
}

def _row_to_order_dict(row, conn=None):
    if not row:
        return None
    d = dict(row)
    d['business_line_name'] = BUSINESS_NAMES.get(d['business_line'], d['business_line'])
    d['status_name'] = STATUS_NAMES.get(d['status'], d['status'])
    d['inspection_result_name'] = RESULT_NAMES.get(d['inspection_result'], None) if d.get('inspection_result') else None
    d['defect_judgment_name'] = DEFECT_NAMES.get(d['defect_judgment'], None) if d.get('defect_judgment') else None

    if conn:
        if d.get('created_by'):
            u = conn.execute('SELECT name, role FROM users WHERE id = ?', (d['created_by'],)).fetchone()
            d['created_by_name'] = u['name'] if u else None
            d['created_by_role'] = u['role'] if u else None
        if d.get('current_handler'):
            u = conn.execute('SELECT name, role FROM users WHERE id = ?', (d['current_handler'],)).fetchone()
            d['current_handler_name'] = u['name'] if u else None
            d['current_handler_role'] = ROLE_NAMES.get(u['role'], u['role']) if u else None
        if d.get('previous_handler_id'):
            u = conn.execute('SELECT name, role FROM users WHERE id = ?', (d['previous_handler_id'],)).fetchone()
            d['previous_handler_name'] = u['name'] if u else None
            d['previous_handler_role'] = ROLE_NAMES.get(u['role'], u['role']) if u else None
    return d

@bp.route('', methods=['GET'])
@login_required
def list_orders():
    page = int(request.args.get('page', 1))
    page_size = int(request.args.get('page_size', 20))
    business_line = request.args.get('business_line')
    status = request.args.get('status')
    keyword = request.args.get('keyword', '').strip()
    is_overdue = request.args.get('is_overdue')
    lack_material = request.args.get('lack_material')

    conn = get_db()
    where = []
    params = []
    if business_line and business_line != 'all':
        where.append('business_line = ?')
        params.append(business_line)
    if status and status != 'all':
        where.append('status = ?')
        params.append(status)
    if is_overdue:
        where.append('is_overdue = ?')
        params.append(int(is_overdue))
    if lack_material:
        where.append('lack_material = ?')
        params.append(int(lack_material))
    if keyword:
        where.append('(order_no LIKE ? OR material_name LIKE ? OR supplier LIKE ?)')
        kw = f'%{keyword}%'
        params.extend([kw, kw, kw])

    where_sql = 'WHERE ' + ' AND '.join(where) if where else ''

    total = conn.execute(f'SELECT COUNT(*) FROM inspection_orders {where_sql}', params).fetchone()[0]
    offset = (page - 1) * page_size
    rows = conn.execute(
        f'SELECT * FROM inspection_orders {where_sql} ORDER BY created_at DESC LIMIT ? OFFSET ?',
        params + [page_size, offset]
    ).fetchall()

    data = [_row_to_order_dict(r, conn) for r in rows]

    stats_sql = '''
        SELECT
            SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
            SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved,
            SUM(CASE WHEN status = 'synced' THEN 1 ELSE 0 END) AS synced,
            SUM(CASE WHEN status = 'returned' THEN 1 ELSE 0 END) AS returned,
            SUM(CASE WHEN is_overdue = 1 THEN 1 ELSE 0 END) AS overdue,
            SUM(CASE WHEN lack_material = 1 THEN 1 ELSE 0 END) AS lack,
            SUM(CASE WHEN is_concurrent_conflict = 1 THEN 1 ELSE 0 END) AS conflict,
            COUNT(*) AS total
        FROM inspection_orders
    '''
    stats_row = conn.execute(stats_sql).fetchone()
    stats = dict(stats_row)

    conn.close()
    return jsonify({
        'code': 0,
        'data': data,
        'pagination': {
            'page': page,
            'page_size': page_size,
            'total': total,
            'total_pages': (total + page_size - 1) // page_size
        },
        'stats': stats,
        'enum': {
            'business_lines': BUSINESS_NAMES,
            'statuses': STATUS_NAMES,
            'roles': ROLE_NAMES
        }
    })

@bp.route('/<int:order_id>', methods=['GET'])
@login_required
def order_detail(order_id):
    conn = get_db()
    row = conn.execute('SELECT * FROM inspection_orders WHERE id = ?', (order_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': '单据不存在', 'code': 404}), 404
    data = _row_to_order_dict(row, conn)

    audits = conn.execute(
        '''SELECT a.*, u.name AS user_name, u.role AS user_role
           FROM audit_trails a LEFT JOIN users u ON a.action_user_id = u.id
           WHERE a.order_id = ? ORDER BY a.created_at ASC, a.id ASC''',
        (order_id,)
    ).fetchall()
    data['audit_trails'] = [dict(a) for a in audits]

    attachments = conn.execute(
        'SELECT * FROM attachments WHERE order_id = ? ORDER BY created_at DESC',
        (order_id,)
    ).fetchall()
    data['attachments'] = [dict(a) for a in attachments]

    steps = []
    steps.append({
        'index': 1,
        'role': '生产计划员',
        'role_key': 'planner',
        'action': '创建单据',
        'description': '创建并提交来料检验单',
        'done': data['created_by'] is not None,
        'timestamp': data['created_at'],
        'user': data.get('created_by_name')
    })
    steps.append({
        'index': 2,
        'role': '车间主任',
        'role_key': 'director',
        'action': '处理检验/不良判定',
        'description': '完成检验或判定，进入审核通过',
        'done': data['status'] in ('approved', 'synced', 'returned'),
        'timestamp': next((a['created_at'] for a in data['audit_trails'] if a['action_type'] in ('检验处理', '不良判定', '退回')), None),
        'user': data.get('previous_handler_name') if data['status'] in ('approved', 'synced') else None
    })
    steps.append({
        'index': 3,
        'role': '厂务经理',
        'role_key': 'manager',
        'action': '复核并同步',
        'description': '复核通过后同步 ERP，完成闭环',
        'done': data['status'] == 'synced',
        'timestamp': next((a['created_at'] for a in data['audit_trails'] if a['action_type'] == '复核同步'), None),
        'user': data.get('previous_handler_name') if data['status'] == 'synced' else None
    })
    data['processing_steps'] = steps
    data['can_correct'] = (g.current_user['role'] == 'planner') and (data['status'] in ('pending', 'returned'))
    data['can_process'] = (g.current_user['role'] == 'director') and (data['status'] == 'pending')
    data['can_review'] = (g.current_user['role'] == 'manager') and (data['status'] == 'approved')
    conn.close()
    return jsonify({'code': 0, 'data': data})

@bp.route('', methods=['POST'])
@role_required('planner')
def create_order():
    data = request.get_json(silent=True) or {}
    required = ['business_line', 'material_name', 'quantity', 'plan_date', 'deadline']
    for f in required:
        if not data.get(f):
            return jsonify({'error': f'缺少必填字段：{f}', 'code': 400}), 400

    conn = get_db()
    cursor = conn.cursor()
    seq = cursor.execute('SELECT COUNT(*) FROM inspection_orders').fetchone()[0] + 1
    order_no = f'INSP-2026-{seq:06d}'

    cursor.execute('''
        INSERT INTO inspection_orders
        (order_no, business_line, material_name, material_code, supplier, quantity, unit,
         plan_date, deadline, status, inspection_result, defect_judgment, lack_material,
         abnormal_reason, evidence, created_by, current_handler, previous_handler_id,
         previous_comment, audit_remark, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, NULL, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?)
    ''', (
        order_no, data['business_line'], data['material_name'],
        data.get('material_code', ''), data.get('supplier', ''),
        int(data['quantity']), data.get('unit', '件'),
        data['plan_date'], data['deadline'],
        int(data.get('lack_material', 0)),
        data.get('abnormal_reason', ''), data.get('evidence', ''),
        g.current_user['id'],
        2,
        data.get('remark', '')
    ))
    new_id = cursor.lastrowid
    cursor.execute('''
        INSERT INTO audit_trails
        (order_id, action_type, old_status, new_status, action_user_id, action_user_name, action_user_role, comment, abnormal_reason, ip_address)
        VALUES (?, '创建', NULL, 'pending', ?, ?, ?, ?, ?, ?)
    ''', (
        new_id, g.current_user['id'], g.current_user['name'], g.current_user['role'],
        data.get('remark', '创建来料检验单'),
        data.get('abnormal_reason'),
        request.remote_addr
    ))
    conn.commit()
    conn.close()
    return jsonify({'code': 0, 'message': '创建成功', 'data': {'id': new_id, 'order_no': order_no}}), 201

@bp.route('/<int:order_id>/correct', methods=['PUT'])
@role_required('planner')
def correct_order(order_id):
    data = request.get_json(silent=True) or {}
    conn = get_db()
    row = conn.execute('SELECT * FROM inspection_orders WHERE id = ?', (order_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': '单据不存在', 'code': 404}), 404
    if row['status'] not in ('pending', 'returned'):
        conn.close()
        return jsonify({'error': '当前状态不允许补正，只有待审核或已退回可补正', 'code': 400}), 400

    fields = []
    values = []
    correction_details = []
    for key in ['material_name', 'material_code', 'supplier', 'quantity', 'unit',
                'plan_date', 'deadline', 'lack_material', 'abnormal_reason',
                'evidence', 'inspection_result', 'defect_judgment', 'remark']:
        if key in data:
            old_v = row[key]
            new_v = data[key]
            if str(old_v) != str(new_v):
                fields.append(f'{key} = ?')
                values.append(new_v)
                correction_details.append(f'{key}: {old_v} → {new_v}')

    if not fields:
        conn.close()
        return jsonify({'code': 0, 'message': '无实际变更', 'data': None})

    fields.append('updated_at = CURRENT_TIMESTAMP')
    values.append(order_id)
    conn.execute(f"UPDATE inspection_orders SET {', '.join(fields)} WHERE id = ?", values)
    conn.execute('''
        INSERT INTO audit_trails
        (order_id, action_type, old_status, new_status, action_user_id, action_user_name, action_user_role,
         comment, abnormal_reason, correction_detail, ip_address)
        VALUES (?, '补正', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (
        order_id, row['status'], row['status'],
        g.current_user['id'], g.current_user['name'], g.current_user['role'],
        data.get('comment', f'补正 {len(correction_details)} 项字段'),
        data.get('abnormal_reason', row['abnormal_reason']),
        '; '.join(correction_details),
        request.remote_addr
    ))
    conn.commit()
    conn.close()
    return jsonify({'code': 0, 'message': '补正成功，变更已留痕', 'data': {'corrections': correction_details}})

@bp.route('/<int:order_id>/process', methods=['PUT'])
@role_required('director')
def process_order(order_id):
    data = request.get_json(silent=True) or {}
    conn = get_db()
    row = conn.execute('SELECT * FROM inspection_orders WHERE id = ?', (order_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': '单据不存在', 'code': 404}), 404
    if row['status'] != 'pending':
        conn.close()
        return jsonify({'error': '当前状态不是待审核，车间主任只能处理待审核单据', 'code': 400}), 400
    if row['is_concurrent_conflict']:
        expected_version = int(data.get('conflict_version', row['conflict_version']))
        if expected_version != row['conflict_version']:
            conn.close()
            return jsonify({'error': f'并发冲突：该单据已被他人更新，当前版本 {row["conflict_version"]}，请刷新后重试', 'code': 409}), 409

    inspection_result = data.get('inspection_result') or row['inspection_result']
    defect_judgment = data.get('defect_judgment') or row['defect_judgment']
    if row['business_line'] == 'inspection' and not inspection_result:
        conn.close()
        return jsonify({'error': '来料检验业务必须填写检验结果（合格/不合格/部分合格）', 'code': 400}), 400
    if row['business_line'] == 'defect' and not defect_judgment:
        conn.close()
        return jsonify({'error': '不良判定业务必须填写不良判定结果（确认不良/排除不良/待判定）', 'code': 400}), 400
    if row['business_line'] == 'registration':
        if not inspection_result:
            conn.close()
            return jsonify({'error': '来料检验单登记前必须先完成检验结果登记', 'code': 400}), 400
        if not defect_judgment:
            conn.close()
            return jsonify({'error': '来料检验单登记前必须先完成不良判定核对', 'code': 400}), 400

    conn.execute('''
        UPDATE inspection_orders SET
            status = 'approved',
            inspection_result = COALESCE(?, inspection_result),
            defect_judgment = COALESCE(?, defect_judgment),
            evidence = COALESCE(?, evidence),
            abnormal_reason = COALESCE(?, abnormal_reason),
            previous_handler_id = current_handler,
            previous_comment = ?,
            current_handler = 3,
            conflict_version = conflict_version + 1,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    ''', (
        inspection_result, defect_judgment,
        data.get('evidence', row['evidence']),
        data.get('abnormal_reason', row['abnormal_reason']),
        data.get('comment', '车间主任已完成处理'),
        order_id
    ))
    action_type = '检验处理' if row['business_line'] == 'inspection' else (
        '不良判定' if row['business_line'] == 'defect' else '登记处理'
    )
    conn.execute('''
        INSERT INTO audit_trails
        (order_id, action_type, old_status, new_status, action_user_id, action_user_name, action_user_role,
         comment, abnormal_reason, ip_address)
        VALUES (?, ?, 'pending', 'approved', ?, ?, ?, ?, ?, ?)
    ''', (
        order_id, action_type,
        g.current_user['id'], g.current_user['name'], g.current_user['role'],
        data.get('comment', '车间主任处理完成，提交厂务复核'),
        data.get('abnormal_reason', row['abnormal_reason']),
        request.remote_addr
    ))
    conn.commit()
    conn.close()
    return jsonify({'code': 0, 'message': '处理完成，已提交厂务复核', 'data': {'new_status': 'approved'}})

@bp.route('/<int:order_id>/return', methods=['PUT'])
@role_required('manager')
def return_order(order_id):
    data = request.get_json(silent=True) or {}
    conn = get_db()
    row = conn.execute('SELECT * FROM inspection_orders WHERE id = ?', (order_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': '单据不存在', 'code': 404}), 404
    if row['status'] != 'approved':
        conn.close()
        return jsonify({'error': '只有审核通过状态才能退回', 'code': 400}), 400

    conn.execute('''
        UPDATE inspection_orders SET
            status = 'returned',
            previous_handler_id = current_handler,
            previous_comment = ?,
            audit_remark = COALESCE(?, audit_remark),
            current_handler = 2,
            conflict_version = conflict_version + 1,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    ''', (
        data.get('comment', '厂务经理退回，需要重新处理'),
        data.get('audit_remark'),
        order_id
    ))
    conn.execute('''
        INSERT INTO audit_trails
        (order_id, action_type, old_status, new_status, action_user_id, action_user_name, action_user_role,
         comment, abnormal_reason, ip_address)
        VALUES (?, '退回', 'approved', 'returned', ?, ?, ?, ?, ?, ?)
    ''', (
        order_id,
        g.current_user['id'], g.current_user['name'], g.current_user['role'],
        data.get('comment', '退回车间重新处理'),
        data.get('audit_remark', row['audit_remark']),
        request.remote_addr
    ))
    conn.commit()
    conn.close()
    return jsonify({'code': 0, 'message': '已退回至车间主任重新处理', 'data': {'new_status': 'returned'}})

@bp.route('/<int:order_id>/review', methods=['PUT'])
@role_required('manager')
def review_order(order_id):
    data = request.get_json(silent=True) or {}
    conn = get_db()
    row = conn.execute('SELECT * FROM inspection_orders WHERE id = ?', (order_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': '单据不存在', 'code': 404}), 404
    if row['status'] != 'approved':
        conn.close()
        return jsonify({'error': '只有审核通过状态才能进行厂务复核同步', 'code': 400}), 400

    conn.execute('''
        UPDATE inspection_orders SET
            status = 'synced',
            previous_handler_id = current_handler,
            previous_comment = ?,
            audit_remark = COALESCE(?, audit_remark),
            current_handler = NULL,
            conflict_version = conflict_version + 1,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    ''', (
        data.get('comment', '厂务经理复核通过，已同步 ERP'),
        data.get('audit_remark'),
        order_id
    ))
    conn.execute('''
        INSERT INTO audit_trails
        (order_id, action_type, old_status, new_status, action_user_id, action_user_name, action_user_role,
         comment, abnormal_reason, ip_address)
        VALUES (?, '复核同步', 'approved', 'synced', ?, ?, ?, ?, ?, ?)
    ''', (
        order_id,
        g.current_user['id'], g.current_user['name'], g.current_user['role'],
        data.get('comment', '厂务经理复核通过，完成闭环'),
        data.get('audit_remark', row['audit_remark']),
        request.remote_addr
    ))
    conn.commit()
    conn.close()
    return jsonify({'code': 0, 'message': '复核通过，已同步完成闭环', 'data': {'new_status': 'synced'}})

@bp.route('/batch-process', methods=['POST'])
@role_required('director', 'manager')
def batch_process():
    data = request.get_json(silent=True) or {}
    ids = data.get('ids') or []
    target_status = data.get('target_status')
    comment = data.get('comment', '')
    if not ids or not target_status:
        return jsonify({'error': '缺少必要参数：ids、target_status', 'code': 400}), 400

    conn = get_db()
    rows = conn.execute(
        f'SELECT * FROM inspection_orders WHERE id IN ({",".join("?" * len(ids))})',
        ids
    ).fetchall()
    if len(rows) != len(ids):
        conn.close()
        return jsonify({'error': '部分单据不存在', 'code': 400}), 400

    overdue_ids = [r['id'] for r in rows if r['is_overdue']]
    if overdue_ids and len(overdue_ids) == len(rows) and len(rows) > 1:
        conn.close()
        return jsonify({
            'error': f'月底批量处理失败：所选 {len(overdue_ids)} 张单据全部逾期，不能整批放行，请逐条处理',
            'code': 400,
            'data': {'overdue_ids': overdue_ids}
        }), 400

    role = g.current_user['role']
    success = []
    failed = []
    batch_no = f'BATCH-MONTH-{uuid.uuid4().hex[:8].upper()}'

    for r in rows:
        try:
            if role == 'director' and target_status == 'approved':
                if r['status'] != 'pending':
                    failed.append({'id': r['id'], 'order_no': r['order_no'], 'reason': '状态非待审核'})
                    continue
                if r['is_overdue'] and r['id'] in overdue_ids and data.get('skip_overdue_check') != True:
                    failed.append({'id': r['id'], 'order_no': r['order_no'], 'reason': '逾期单据，请逐条处理'})
                    continue
                if r['business_line'] == 'registration':
                    if not r['inspection_result'] or not r['defect_judgment']:
                        failed.append({'id': r['id'], 'order_no': r['order_no'], 'reason': '登记前未完成检验/不良判定'})
                        continue
                conn.execute('''
                    UPDATE inspection_orders SET
                        status = 'approved', previous_handler_id = current_handler,
                        previous_comment = ?, current_handler = 3, batch_no = ?,
                        conflict_version = conflict_version + 1, updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                ''', (comment, batch_no, r['id']))
                action_type = '检验处理' if r['business_line'] == 'inspection' else ('不良判定' if r['business_line'] == 'defect' else '登记处理')
                conn.execute('''
                    INSERT INTO audit_trails
                    (order_id, action_type, old_status, new_status, action_user_id, action_user_name, action_user_role, comment, ip_address)
                    VALUES (?, ?, 'pending', 'approved', ?, ?, ?, ?, ?)
                ''', (r['id'], f'批量{action_type}', g.current_user['id'], g.current_user['name'], g.current_user['role'], comment + ' (月底批量处理)', request.remote_addr))
                success.append({'id': r['id'], 'order_no': r['order_no']})
            elif role == 'manager' and target_status == 'synced':
                if r['status'] != 'approved':
                    failed.append({'id': r['id'], 'order_no': r['order_no'], 'reason': '状态非审核通过'})
                    continue
                if r['is_overdue'] and r['id'] in overdue_ids and data.get('skip_overdue_check') != True:
                    failed.append({'id': r['id'], 'order_no': r['order_no'], 'reason': '逾期单据，请逐条处理'})
                    continue
                conn.execute('''
                    UPDATE inspection_orders SET
                        status = 'synced', previous_handler_id = current_handler,
                        previous_comment = ?, current_handler = NULL, batch_no = ?,
                        conflict_version = conflict_version + 1, updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                ''', (comment, batch_no, r['id']))
                conn.execute('''
                    INSERT INTO audit_trails
                    (order_id, action_type, old_status, new_status, action_user_id, action_user_name, action_user_role, comment, ip_address)
                    VALUES (?, '批量复核同步', 'approved', 'synced', ?, ?, ?, ?, ?)
                ''', (r['id'], g.current_user['id'], g.current_user['name'], g.current_user['role'], comment + ' (月底批量同步)', request.remote_addr))
                success.append({'id': r['id'], 'order_no': r['order_no']})
            else:
                failed.append({'id': r['id'], 'order_no': r['order_no'], 'reason': f'角色{role}不支持的目标状态{target_status}'})
        except Exception as e:
            failed.append({'id': r['id'], 'order_no': r['order_no'], 'reason': str(e)})

    conn.execute('''
        INSERT INTO batch_records
        (batch_no, order_count, success_count, fail_count, fail_details, operator_id, operator_name)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ''', (
        batch_no, len(rows), len(success), len(failed),
        str(failed) if failed else None,
        g.current_user['id'], g.current_user['name']
    ))
    conn.commit()
    conn.close()
    return jsonify({
        'code': 0,
        'message': f'月底批量处理完成：成功 {len(success)}，失败 {len(failed)}',
        'data': {
            'batch_no': batch_no,
            'success': success,
            'failed': failed,
            'overdue_ids': overdue_ids
        }
    })

@bp.route('/<int:order_id>/audit-trails', methods=['GET'])
@login_required
def list_audits(order_id):
    conn = get_db()
    rows = conn.execute(
        '''SELECT a.*, u.name AS user_name FROM audit_trails a
           LEFT JOIN users u ON a.action_user_id = u.id
           WHERE a.order_id = ? ORDER BY a.created_at ASC''',
        (order_id,)
    ).fetchall()
    conn.close()
    return jsonify({'code': 0, 'data': [dict(r) for r in rows]})

@bp.route('/stats/overview', methods=['GET'])
@login_required
def stats_overview():
    conn = get_db()
    row = conn.execute('''
        SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN business_line = 'inspection' THEN 1 ELSE 0 END) AS inspection_count,
            SUM(CASE WHEN business_line = 'defect' THEN 1 ELSE 0 END) AS defect_count,
            SUM(CASE WHEN business_line = 'registration' THEN 1 ELSE 0 END) AS registration_count,
            SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
            SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved,
            SUM(CASE WHEN status = 'synced' THEN 1 ELSE 0 END) AS synced,
            SUM(CASE WHEN status = 'returned' THEN 1 ELSE 0 END) AS returned,
            SUM(CASE WHEN is_overdue = 1 THEN 1 ELSE 0 END) AS overdue,
            SUM(CASE WHEN lack_material = 1 THEN 1 ELSE 0 END) AS lack_material,
            SUM(CASE WHEN is_concurrent_conflict = 1 THEN 1 ELSE 0 END) AS conflict
        FROM inspection_orders
    ''').fetchone()
    conn.close()
    return jsonify({'code': 0, 'data': dict(row)})
