import os
import json
import hashlib
import secrets
from datetime import datetime, timedelta
from functools import wraps
from flask import Flask, request, jsonify, g
from flask_cors import CORS
from dotenv import load_dotenv

from models import (
    init_db, get_db, row_to_dict, rows_to_list,
    ROLE_MAPPING, STATUS_MAPPING, STAGE_MAPPING
)

load_dotenv()

app = Flask(__name__)
app.config['SECRET_KEY'] = os.getenv('SECRET_KEY', 'dev-secret-key')
app.config['PORT'] = int(os.getenv('FLASK_PORT', 8006))

CORS_ORIGIN = os.getenv('CORS_ORIGIN', 'http://localhost:3006')
CORS(app, resources={r"/api/*": {"origins": CORS_ORIGIN}}, supports_credentials=True)

tokens = {}


def generate_token(user_id):
    token = secrets.token_hex(32)
    tokens[token] = {
        'user_id': user_id,
        'expires_at': (datetime.now() + timedelta(days=7)).isoformat()
    }
    return token


def get_current_user():
    auth_header = request.headers.get('Authorization')
    if not auth_header or not auth_header.startswith('Bearer '):
        return None
    
    token = auth_header.replace('Bearer ', '')
    token_data = tokens.get(token)
    
    if not token_data:
        return None
    
    if datetime.fromisoformat(token_data['expires_at']) < datetime.now():
        del tokens[token]
        return None
    
    conn = get_db()
    user = conn.execute('SELECT * FROM users WHERE id = ?', (token_data['user_id'],)).fetchone()
    conn.close()
    
    return row_to_dict(user)


def require_auth(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({'error': '未授权，请登录'}), 401
        g.current_user = user
        return f(*args, **kwargs)
    return decorated


def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()


def add_role_info(user):
    if user:
        user['role_name'] = ROLE_MAPPING.get(user['role'], user['role'])
    return user


def add_status_info(bill):
    if bill:
        status = bill.get('status', '')
        bill['status_name'] = STATUS_MAPPING.get(status, status)
    return bill


def enrich_evidence(e):
    if not e:
        return e
    stage = e.get('stage', '')
    e['category'] = stage
    e['stage_name'] = STAGE_MAPPING.get(stage, stage) if stage else ''
    e['uploaded_by'] = e.get('handler_name') or e.get('uploader_name') or ''
    e['uploaded_at'] = e.get('created_at', '')
    return e


def enrich_exception(ex):
    if not ex:
        return ex
    stage = ex.get('stage', '')
    ex['category'] = stage
    ex['stage_name'] = STAGE_MAPPING.get(stage, stage) if stage else ''
    ex['type'] = ex.get('field', '')
    original = ex.get('original_value', '')
    corrected = ex.get('corrected_value', '')
    if corrected:
        ex['correction'] = f'{original} → {corrected}'
    else:
        ex['correction'] = ''
    ex['recorded_by'] = ex.get('handler_name') or ex.get('handler_name_from_join') or ''
    ex['recorded_at'] = ex.get('created_at', '')
    return ex


def enrich_audit(a):
    if not a:
        return a
    a['performed_by'] = a.get('operator_name') or ''
    a['performed_at'] = a.get('created_at', '')
    a['note'] = a.get('remark', '')
    a['from_status'] = a.get('old_status', '')
    a['to_status'] = a.get('new_status', '')
    a['from_status_name'] = STATUS_MAPPING.get(a.get('old_status', ''), a.get('old_status', ''))
    a['to_status_name'] = STATUS_MAPPING.get(a.get('new_status', ''), a.get('new_status', ''))
    return a


def add_audit_trail(bill_id):
    conn = get_db()
    audits = conn.execute('''
        SELECT a.*, u.full_name as operator_name
        FROM bill_audits a
        LEFT JOIN users u ON a.operator_id = u.id
        WHERE a.bill_id = ?
        ORDER BY a.created_at DESC
    ''', (bill_id,)).fetchall()
    conn.close()
    audit_list = rows_to_list(audits)
    return [enrich_audit(a) for a in audit_list]


def get_request_data():
    if request.content_type and 'multipart/form-data' in request.content_type:
        data = {}
        for key in request.form:
            data[key] = request.form[key]
        return data
    return request.get_json(silent=True) or {}


@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')
    
    if not username or not password:
        return jsonify({'error': '请输入用户名和密码'}), 400
    
    conn = get_db()
    user = conn.execute('SELECT * FROM users WHERE username = ?', (username,)).fetchone()
    conn.close()
    
    if not user:
        return jsonify({'error': '用户名或密码错误'}), 401
    
    user_dict = row_to_dict(user)
    if user_dict['password'] != hash_password(password):
        return jsonify({'error': '用户名或密码错误'}), 401
    
    token = generate_token(user_dict['id'])
    user_dict = add_role_info(user_dict)
    user_dict.pop('password', None)
    
    return jsonify({
        'token': token,
        'user': user_dict,
        'role': user_dict['role'],
        'role_name': user_dict['role_name'],
        'current_role': user_dict['role'],
        'current_role_name': user_dict['role_name']
    })


@app.route('/api/auth/me', methods=['GET'])
@require_auth
def get_me():
    user = add_role_info(g.current_user)
    user.pop('password', None)
    return jsonify({
        'user': user,
        'role': user['role'],
        'role_name': user['role_name'],
        'current_role': user['role'],
        'current_role_name': user['role_name']
    })


@app.route('/api/legal-bills', methods=['GET'])
@require_auth
def list_bills():
    status = request.args.get('status')
    role = request.args.get('role')
    current_user = g.current_user
    
    conn = get_db()
    query = '''
        SELECT lb.*, 
               u1.full_name as registrant_name,
               u2.full_name as supervisor_name,
               u3.full_name as reviewer_name
        FROM legal_bills lb
        LEFT JOIN users u1 ON lb.registrant_id = u1.id
        LEFT JOIN users u2 ON lb.supervisor_id = u2.id
        LEFT JOIN users u3 ON lb.reviewer_id = u3.id
        WHERE 1=1
    '''
    params = []
    
    if status:
        query += ' AND lb.status = ?'
        params.append(status)
    else:
        effective_role = role or current_user['role']
        
        if effective_role in ['case_assistant', 'registrant']:
            query += ' AND lb.status = ?'
            params.append('pending')
        elif effective_role == 'lawyer':
            query += ' AND lb.status = ?'
            params.append('accepted')
        elif effective_role == 'supervisor':
            query += ' AND lb.status IN (?, ?)'
            params.extend(['pending', 'accepted'])
        elif effective_role == 'reviewer':
            query += ' AND lb.status IN (?, ?)'
            params.extend(['accepted', 'verified'])
        elif effective_role == 'director':
            pass
    
    query += ' ORDER BY lb.created_at DESC'
    
    bills = conn.execute(query, params).fetchall()
    conn.close()
    
    bill_list = rows_to_list(bills)
    bill_list = [add_status_info(bill) for bill in bill_list]
    
    user_info = add_role_info(current_user)
    user_info.pop('password', None)
    
    return jsonify({
        'bills': bill_list,
        'total': len(bill_list),
        'current_role': user_info['role'],
        'current_role_name': user_info['role_name'],
        'current_user': user_info
    })


@app.route('/api/legal-bills/<int:bill_id>', methods=['GET'])
@require_auth
def get_bill(bill_id):
    conn = get_db()
    bill = conn.execute('''
        SELECT lb.*, 
               u1.full_name as registrant_name,
               u2.full_name as supervisor_name,
               u3.full_name as reviewer_name
        FROM legal_bills lb
        LEFT JOIN users u1 ON lb.registrant_id = u1.id
        LEFT JOIN users u2 ON lb.supervisor_id = u2.id
        LEFT JOIN users u3 ON lb.reviewer_id = u3.id
        WHERE lb.id = ?
    ''', (bill_id,)).fetchone()
    conn.close()
    
    if not bill:
        return jsonify({'error': '账单不存在'}), 404
    
    bill_dict = row_to_dict(bill)
    bill_dict = add_status_info(bill_dict)
    
    audits = add_audit_trail(bill_id)
    
    user_info = add_role_info(g.current_user)
    user_info.pop('password', None)
    
    return jsonify({
        'bill': bill_dict,
        'audits': audits,
        'current_role': user_info['role'],
        'current_role_name': user_info['role_name'],
        'current_user': user_info
    })


@app.route('/api/legal-bills', methods=['POST'])
@require_auth
def create_bill():
    current_user = g.current_user
    if current_user['role'] not in ['registrant', 'case_assistant']:
        return jsonify({'error': '权限不足，只有登记员可以创建账单'}), 403
    
    data = request.get_json()
    required_fields = ['bill_no', 'client_name', 'amount']
    for field in required_fields:
        if field not in data:
            return jsonify({'error': f'缺少必填字段: {field}'}), 400
    
    conn = get_db()
    existing = conn.execute('SELECT id FROM legal_bills WHERE bill_no = ?', (data['bill_no'],)).fetchone()
    if existing:
        conn.close()
        return jsonify({'error': '账单编号已存在'}), 400
    
    cursor = conn.cursor()
    cursor.execute('''
        INSERT INTO legal_bills 
        (bill_no, batch_no, source, client_name, case_no, lawyer_name, 
         amount, bill_date, due_date, status, registrant_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    ''', (
        data['bill_no'],
        data.get('batch_no'),
        data.get('source'),
        data.get('client_name'),
        data.get('case_no'),
        data.get('lawyer_name'),
        data.get('amount'),
        data.get('bill_date'),
        data.get('due_date'),
        current_user['id']
    ))
    
    bill_id = cursor.lastrowid
    
    cursor.execute('''
        INSERT INTO bill_audits 
        (bill_id, operator_id, operator_role, action, old_status, new_status, remark)
        VALUES (?, ?, ?, 'create', NULL, 'pending', '创建账单')
    ''', (bill_id, current_user['id'], current_user['role']))
    
    conn.commit()
    conn.close()
    
    user_info = add_role_info(current_user)
    user_info.pop('password', None)
    
    return jsonify({
        'message': '账单创建成功',
        'bill_id': bill_id,
        'current_role': user_info['role'],
        'current_role_name': user_info['role_name'],
        'current_user': user_info
    }), 201


@app.route('/api/legal-bills/<int:bill_id>/status', methods=['PUT'])
@require_auth
def update_bill_status(bill_id):
    current_user = g.current_user
    data = request.get_json()
    new_status = data.get('status')
    remark = data.get('remark', '')
    
    if not new_status:
        return jsonify({'error': '缺少状态字段'}), 400
    
    conn = get_db()
    bill = conn.execute('SELECT * FROM legal_bills WHERE id = ?', (bill_id,)).fetchone()
    if not bill:
        conn.close()
        return jsonify({'error': '账单不存在'}), 404
    
    bill_dict = row_to_dict(bill)
    old_status = bill_dict['status']
    
    valid_transitions = {
        'registrant': {'pending': 'accepted'},
        'supervisor': {'accepted': 'verified', 'pending': 'accepted'},
        'reviewer': {'accepted': 'verified', 'verified': 'verified'}
    }
    
    user_role = current_user['role']
    if user_role not in valid_transitions:
        conn.close()
        return jsonify({'error': '权限不足'}), 403
    
    if new_status not in valid_transitions[user_role].values():
        conn.close()
        return jsonify({'error': f'{ROLE_MAPPING.get(user_role, user_role)}不能将状态从{old_status}改为{new_status}'}), 400
    
    update_fields = {'status': new_status, 'updated_at': datetime.now().isoformat()}
    
    if user_role == 'supervisor' and new_status in ['accepted', 'verified']:
        update_fields['supervisor_id'] = current_user['id']
    elif user_role == 'reviewer' and new_status == 'verified':
        update_fields['reviewer_id'] = current_user['id']
    
    set_clause = ', '.join([f'{k} = ?' for k in update_fields.keys()])
    params = list(update_fields.values()) + [bill_id]
    
    cursor = conn.cursor()
    cursor.execute(f'UPDATE legal_bills SET {set_clause} WHERE id = ?', params)
    
    action_map = {
        'pending->accepted': '接单',
        'accepted->verified': '审核通过'
    }
    action_key = f'{old_status}->{new_status}'
    action = action_map.get(action_key, '状态变更')
    
    cursor.execute('''
        INSERT INTO bill_audits 
        (bill_id, operator_id, operator_role, action, old_status, new_status, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ''', (bill_id, current_user['id'], current_user['role'], action, old_status, new_status, remark))
    
    updated_bill = conn.execute('''
        SELECT lb.*, 
               u1.full_name as registrant_name,
               u2.full_name as supervisor_name,
               u3.full_name as reviewer_name
        FROM legal_bills lb
        LEFT JOIN users u1 ON lb.registrant_id = u1.id
        LEFT JOIN users u2 ON lb.supervisor_id = u2.id
        LEFT JOIN users u3 ON lb.reviewer_id = u3.id
        WHERE lb.id = ?
    ''', (bill_id,)).fetchone()
    
    conn.commit()
    conn.close()
    
    bill_dict = row_to_dict(updated_bill)
    bill_dict = add_status_info(bill_dict)
    
    user_info = add_role_info(current_user)
    user_info.pop('password', None)
    
    return jsonify({
        'message': '状态更新成功',
        'bill': bill_dict,
        'current_role': user_info['role'],
        'current_role_name': user_info['role_name'],
        'current_user': user_info
    })


@app.route('/api/legal-bills/batch-import', methods=['POST'])
@require_auth
def batch_import_bills():
    current_user = g.current_user
    data = request.get_json()
    bills = data.get('bills', [])
    batch_no = data.get('batch_no', f'BATCH{datetime.now().strftime("%Y%m%d%H%M%S")}')
    
    if not bills:
        return jsonify({'error': '没有要导入的账单数据'}), 400
    
    conn = get_db()
    cursor = conn.cursor()
    
    success_items = []
    failed_items = []
    duplicate_items = []
    total = len(bills)
    
    for idx, bill_data in enumerate(bills):
        try:
            required_fields = ['bill_no', 'client_name', 'amount']
            missing = [f for f in required_fields if f not in bill_data]
            if missing:
                failed_items.append({
                    'index': idx,
                    'bill_no': bill_data.get('bill_no', '未知'),
                    'error': f'缺少必填字段: {", ".join(missing)}',
                    'data': bill_data
                })
                continue
            
            existing = cursor.execute(
                'SELECT id FROM legal_bills WHERE bill_no = ?', 
                (bill_data['bill_no'],)
            ).fetchone()
            
            if existing:
                duplicate_items.append({
                    'index': idx,
                    'bill_no': bill_data['bill_no'],
                    'error': '账单编号重复'
                })
                
                cursor.execute('''
                    INSERT INTO bill_offline_ledger 
                    (batch_no, source, original_content, difference, duplicate_flag, import_time)
                    VALUES (?, ?, ?, ?, 1, ?)
                ''', (
                    batch_no,
                    bill_data.get('source', 'batch_import'),
                    json.dumps(bill_data, ensure_ascii=False),
                    '账单编号重复',
                    datetime.now().isoformat()
                ))
                continue
            
            cursor.execute('''
                INSERT INTO legal_bills 
                (bill_no, batch_no, source, client_name, case_no, lawyer_name, 
                 amount, bill_date, due_date, status, registrant_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
            ''', (
                bill_data['bill_no'],
                batch_no,
                bill_data.get('source', 'batch_import'),
                bill_data.get('client_name'),
                bill_data.get('case_no'),
                bill_data.get('lawyer_name'),
                bill_data.get('amount'),
                bill_data.get('bill_date'),
                bill_data.get('due_date'),
                current_user['id']
            ))
            
            bill_id = cursor.lastrowid
            
            cursor.execute('''
                INSERT INTO bill_audits 
                (bill_id, operator_id, operator_role, action, old_status, new_status, remark)
                VALUES (?, ?, ?, 'batch_import', NULL, 'pending', '批量导入创建')
            ''', (bill_id, current_user['id'], current_user['role']))
            
            cursor.execute('''
                INSERT INTO bill_offline_ledger 
                (bill_id, batch_no, source, original_content, import_time)
                VALUES (?, ?, ?, ?, ?)
            ''', (
                bill_id,
                batch_no,
                bill_data.get('source', 'batch_import'),
                json.dumps(bill_data, ensure_ascii=False),
                datetime.now().isoformat()
            ))
            
            success_items.append({
                'id': bill_id,
                'bill_no': bill_data['bill_no'],
                'client_name': bill_data.get('client_name'),
                'case_no': bill_data.get('case_no'),
                'amount': bill_data.get('amount'),
                'status': 'pending',
                'status_name': STATUS_MAPPING.get('pending', 'pending')
            })
            
        except Exception as e:
            failed_items.append({
                'index': idx,
                'bill_no': bill_data.get('bill_no', '未知'),
                'error': str(e),
                'data': bill_data
            })
    
    conn.commit()
    conn.close()
    
    user_info = add_role_info(current_user)
    user_info.pop('password', None)
    
    success_count = len(success_items)
    failed_count = len(failed_items)
    duplicate_count = len(duplicate_items)
    
    return jsonify({
        'total': total,
        'success_count': success_count,
        'failed_count': failed_count,
        'duplicate_count': duplicate_count,
        'batch_no': batch_no,
        'success_items': success_items,
        'failed_items': failed_items,
        'duplicate_items': duplicate_items,
        'message': f'批量导入完成，成功{success_count}条，失败{failed_count}条，重复{duplicate_count}条',
        'current_role': user_info['role'],
        'current_role_name': user_info['role_name'],
        'current_user': user_info
    })


@app.route('/api/legal-bills/<int:bill_id>/evidence', methods=['GET'])
@require_auth
def list_evidence(bill_id):
    conn = get_db()
    evidence = conn.execute('''
        SELECT be.id, be.bill_id, be.type, be.description, be.file_name, 
               be.stage, be.uploader_id, be.handler_name, be.difference,
               be.audit_remark, be.created_at, u.full_name as uploader_name,
               COALESCE(be.handler_name, u.full_name) as handler_name
        FROM bill_evidence be
        LEFT JOIN users u ON be.uploader_id = u.id
        WHERE be.bill_id = ?
        ORDER BY be.created_at DESC
    ''', (bill_id,)).fetchall()
    conn.close()

    evidence_list = rows_to_list(evidence)
    evidence_list = [enrich_evidence(e) for e in evidence_list]

    user_info = add_role_info(g.current_user)
    user_info.pop('password', None)

    return jsonify({
        'evidence': evidence_list,
        'current_role': user_info['role'],
        'current_role_name': user_info['role_name'],
        'current_user': user_info
    })


@app.route('/api/legal-bills/<int:bill_id>/evidence', methods=['POST'])
@require_auth
def add_evidence(bill_id):
    current_user = g.current_user
    data = get_request_data()

    if not data.get('description'):
        return jsonify({'error': '请填写证据描述'}), 400

    stage = data.get('stage')
    stage_name = STAGE_MAPPING.get(stage, stage) if stage else ''
    difference = data.get('difference', '')

    file_name = data.get('file_name')
    if not file_name and request.content_type and 'multipart/form-data' in request.content_type:
        uploaded = request.files.get('file')
        if uploaded and uploaded.filename:
            file_name = uploaded.filename

    conn = get_db()
    bill = conn.execute('SELECT id, status FROM legal_bills WHERE id = ?', (bill_id,)).fetchone()
    if not bill:
        conn.close()
        return jsonify({'error': '账单不存在'}), 404

    cursor = conn.cursor()

    audit_remark_text = f'添加证据: {data.get("description")[:50]}'
    if stage:
        audit_remark_text = f'[{stage_name}] {audit_remark_text}'
    if difference:
        audit_remark_text = f'{audit_remark_text} (差异: {difference})'
    if file_name:
        audit_remark_text = f'{audit_remark_text} [附件: {file_name}]'

    cursor.execute('''
        INSERT INTO bill_evidence 
        (bill_id, type, description, file_name, stage, uploader_id, handler_name, difference, audit_remark)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (
        bill_id,
        data.get('type', 'other'),
        data.get('description'),
        file_name,
        stage,
        current_user['id'],
        current_user.get('full_name'),
        difference,
        audit_remark_text
    ))

    evidence_id = cursor.lastrowid

    cursor.execute('''
        INSERT INTO bill_audits 
        (bill_id, operator_id, operator_role, action, old_status, new_status, remark)
        VALUES (?, ?, ?, 'add_evidence', ?, ?, ?)
    ''', (
        bill_id, 
        current_user['id'], 
        current_user['role'],
        bill['status'],
        bill['status'],
        audit_remark_text
    ))

    evidence = conn.execute('''
        SELECT be.id, be.bill_id, be.type, be.description, be.file_name, 
               be.stage, be.uploader_id, be.handler_name, be.difference,
               be.audit_remark, be.created_at, u.full_name as uploader_name,
               COALESCE(be.handler_name, u.full_name) as handler_name
        FROM bill_evidence be
        LEFT JOIN users u ON be.uploader_id = u.id
        WHERE be.id = ?
    ''', (evidence_id,)).fetchone()

    conn.commit()
    conn.close()

    evidence_dict = row_to_dict(evidence)
    evidence_dict = enrich_evidence(evidence_dict)

    user_info = add_role_info(current_user)
    user_info.pop('password', None)

    return jsonify({
        'message': '证据添加成功',
        'evidence': evidence_dict,
        'current_role': user_info['role'],
        'current_role_name': user_info['role_name'],
        'current_user': user_info
    }), 201


@app.route('/api/legal-bills/<int:bill_id>/exceptions', methods=['GET'])
@require_auth
def list_exceptions(bill_id):
    conn = get_db()
    exceptions = conn.execute('''
        SELECT be.id, be.bill_id, be.field, be.original_value, be.corrected_value,
               be.reason, be.stage, be.handler_id, be.handler_name, be.difference,
               be.audit_remark, be.created_at, u.full_name as handler_name_from_join,
               COALESCE(be.handler_name, u.full_name) as handler_name
        FROM bill_exceptions be
        LEFT JOIN users u ON be.handler_id = u.id
        WHERE be.bill_id = ?
        ORDER BY be.created_at DESC
    ''', (bill_id,)).fetchall()
    conn.close()

    exception_list = rows_to_list(exceptions)
    exception_list = [enrich_exception(ex) for ex in exception_list]

    user_info = add_role_info(g.current_user)
    user_info.pop('password', None)

    return jsonify({
        'exceptions': exception_list,
        'current_role': user_info['role'],
        'current_role_name': user_info['role_name'],
        'current_user': user_info
    })


@app.route('/api/legal-bills/<int:bill_id>/exceptions', methods=['POST'])
@require_auth
def add_exception(bill_id):
    current_user = g.current_user
    data = get_request_data()

    if current_user['role'] not in ['reviewer', 'supervisor', 'registrant']:
        return jsonify({'error': '权限不足'}), 403

    required_fields = ['field', 'original_value', 'reason']
    for field in required_fields:
        if field not in data:
            return jsonify({'error': f'缺少必填字段: {field}'}), 400

    stage = data.get('stage')
    stage_name = STAGE_MAPPING.get(stage, stage) if stage else ''

    original_value = data.get('original_value', '')
    corrected_value = data.get('corrected_value', '')
    difference = f'{original_value} → {corrected_value}' if corrected_value else original_value

    conn = get_db()
    bill = conn.execute('SELECT * FROM legal_bills WHERE id = ?', (bill_id,)).fetchone()
    if not bill:
        conn.close()
        return jsonify({'error': '账单不存在'}), 404

    bill_dict = row_to_dict(bill)

    audit_remark_text = f'异常记录: {data.get("field")} - {difference}'
    if stage:
        audit_remark_text = f'[{stage_name}] {audit_remark_text}'

    cursor = conn.cursor()
    cursor.execute('''
        INSERT INTO bill_exceptions 
        (bill_id, field, original_value, corrected_value, reason, stage, handler_id, handler_name, difference, audit_remark)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (
        bill_id,
        data.get('field'),
        original_value,
        corrected_value,
        data.get('reason'),
        stage,
        current_user['id'],
        current_user.get('full_name'),
        difference,
        audit_remark_text
    ))

    exception_id = cursor.lastrowid

    if corrected_value and data.get('field') in bill_dict:
        field = data['field']
        cursor.execute(
            f'UPDATE legal_bills SET {field} = ?, updated_at = ? WHERE id = ?',
            (corrected_value, datetime.now().isoformat(), bill_id)
        )

    cursor.execute('''
        INSERT INTO bill_audits 
        (bill_id, operator_id, operator_role, action, old_status, new_status, remark)
        VALUES (?, ?, ?, 'add_exception', ?, ?, ?)
    ''', (
        bill_id,
        current_user['id'],
        current_user['role'],
        bill_dict['status'],
        bill_dict['status'],
        audit_remark_text
    ))

    exception = conn.execute('''
        SELECT be.id, be.bill_id, be.field, be.original_value, be.corrected_value,
               be.reason, be.stage, be.handler_id, be.handler_name, be.difference,
               be.audit_remark, be.created_at, u.full_name as handler_name_from_join,
               COALESCE(be.handler_name, u.full_name) as handler_name
        FROM bill_exceptions be
        LEFT JOIN users u ON be.handler_id = u.id
        WHERE be.id = ?
    ''', (exception_id,)).fetchone()

    conn.commit()
    conn.close()

    exception_dict = row_to_dict(exception)
    exception_dict = enrich_exception(exception_dict)

    user_info = add_role_info(current_user)
    user_info.pop('password', None)

    return jsonify({
        'message': '异常记录添加成功',
        'exception': exception_dict,
        'current_role': user_info['role'],
        'current_role_name': user_info['role_name'],
        'current_user': user_info
    }), 201


@app.route('/api/dashboard/stats', methods=['GET'])
@require_auth
def get_dashboard_stats():
    current_user = g.current_user
    
    conn = get_db()
    
    total_bills = conn.execute('SELECT COUNT(*) as count FROM legal_bills').fetchone()['count']
    
    pending_count = conn.execute(
        "SELECT COUNT(*) as count FROM legal_bills WHERE status = 'pending'"
    ).fetchone()['count']
    
    accepted_count = conn.execute(
        "SELECT COUNT(*) as count FROM legal_bills WHERE status = 'accepted'"
    ).fetchone()['count']
    
    verified_count = conn.execute(
        "SELECT COUNT(*) as count FROM legal_bills WHERE status = 'verified'"
    ).fetchone()['count']
    
    total_amount = conn.execute(
        'SELECT COALESCE(SUM(amount), 0) as total FROM legal_bills'
    ).fetchone()['total']
    
    exception_count = conn.execute(
        'SELECT COUNT(*) as count FROM bill_exceptions'
    ).fetchone()['count']
    
    evidence_count = conn.execute(
        'SELECT COUNT(*) as count FROM bill_evidence'
    ).fetchone()['count']
    
    today = datetime.now().strftime('%Y-%m-%d')
    today_count = conn.execute(
        'SELECT COUNT(*) as count FROM legal_bills WHERE DATE(created_at) = ?',
        (today,)
    ).fetchone()['count']
    
    my_queue_count = 0
    if current_user['role'] == 'registrant':
        my_queue_count = pending_count
    elif current_user['role'] == 'supervisor':
        my_queue_count = pending_count + accepted_count
    elif current_user['role'] == 'reviewer':
        my_queue_count = accepted_count
    
    conn.close()
    
    user_info = add_role_info(current_user)
    user_info.pop('password', None)
    
    return jsonify({
        'stats': {
            'total_bills': total_bills,
            'pending_count': pending_count,
            'accepted_count': accepted_count,
            'verified_count': verified_count,
            'total_amount': total_amount,
            'exception_count': exception_count,
            'evidence_count': evidence_count,
            'today_count': today_count,
            'my_queue_count': my_queue_count
        },
        'status_mapping': STATUS_MAPPING,
        'role_mapping': ROLE_MAPPING,
        'current_role': user_info['role'],
        'current_role_name': user_info['role_name'],
        'current_user': user_info
    })


@app.route('/api/legal-bills/<int:bill_id>/audits', methods=['GET'])
@require_auth
def get_audits(bill_id):
    audits = add_audit_trail(bill_id)
    
    user_info = add_role_info(g.current_user)
    user_info.pop('password', None)
    
    return jsonify({
        'audits': audits,
        'current_role': user_info['role'],
        'current_role_name': user_info['role_name'],
        'current_user': user_info
    })


@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'ok',
        'service': 'Legal Bill Verification System',
        'port': app.config['PORT'],
        'cors_origin': CORS_ORIGIN
    })


if __name__ == '__main__':
    init_db()
    print(f"Starting server on port {app.config['PORT']}...")
    print(f"CORS origin: {CORS_ORIGIN}")
    app.run(host='0.0.0.0', port=app.config['PORT'], debug=True)
