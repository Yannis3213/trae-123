import json
import uuid
from functools import wraps
from flask import request, jsonify, g
from database import get_db, DEMO_PASSWORD

TOKEN_STORE = {}

STATUS_FLOW = ['pending_assign', 'transferred', 'followed_up']

ROLE_STATUS_TARGET = {
    'front_desk': 'pending_assign',
    'dentist': 'transferred',
    'director': 'followed_up'
}

EVIDENCE_ROLE_PERMISSIONS = {
    'front_desk': ['schedule', 'arrival', 'no_show', 'other'],
    'dentist': ['arrival', 'no_show', 'other'],
    'director': ['other'],
}

def generate_token(user_id: str, role: str, name: str) -> str:
    token = str(uuid.uuid4())
    TOKEN_STORE[token] = {
        'user_id': user_id,
        'role': role,
        'name': name
    }
    return token

def verify_token(token: str):
    return TOKEN_STORE.get(token)

def log_exception(db, appointment_id, operator_id, error_type, error_message, request_data=None, deduplicate=True):
    if deduplicate:
        cursor = db.execute('''
            SELECT id FROM exception_logs
            WHERE appointment_id = ? AND operator_id = ? AND error_type = ? AND error_message = ?
            AND created_at >= datetime('now', '-1 minute')
            ORDER BY created_at DESC LIMIT 1
        ''', (appointment_id, operator_id, error_type, error_message))
        if cursor.fetchone():
            return

    db.execute(
        'INSERT INTO exception_logs (id, appointment_id, operator_id, error_type, error_message, request_data) '
        'VALUES (?, ?, ?, ?, ?, ?)',
        (str(uuid.uuid4()), appointment_id, operator_id, error_type, error_message,
         json.dumps(request_data, ensure_ascii=False) if request_data else None)
    )
    db.commit()

def auth_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = request.headers.get('Authorization', '').replace('Bearer ', '')
        if not token:
            return jsonify({'error': 'Missing authorization token'}), 401
        user_info = verify_token(token)
        if not user_info:
            return jsonify({'error': 'Invalid token'}), 401
        g.user = user_info
        return f(*args, **kwargs)
    return decorated

def validate_status_transition(db, appointment_id, target_status, operator_role, operator_id, version=None):
    cursor = db.execute(
        'SELECT status, version, current_handler_id FROM appointments WHERE id = ?',
        (appointment_id,)
    )
    appointment = cursor.fetchone()
    if not appointment:
        return {'success': False, 'errorCode': 'not_found', 'errorMessage': '预约记录不存在'}

    current_status = appointment['status']
    current_version = appointment['version']

    if version is not None and version != current_version:
        log_exception(db, appointment_id, operator_id, 'old_version',
                      f'版本冲突：期望版本{version}，当前版本{current_version}',
                      {'target_status': target_status, 'expected_version': version, 'current_version': current_version})
        return {'success': False, 'errorCode': 'old_version', 'errorMessage': '数据版本冲突，请刷新后重试'}

    if current_status == target_status:
        log_exception(db, appointment_id, operator_id, 'duplicate_submit',
                      f'重复提交：当前状态已是{target_status}',
                      {'target_status': target_status, 'current_status': current_status})
        return {'success': False, 'errorCode': 'duplicate_submit', 'errorMessage': '请勿重复提交相同状态'}

    expected_target = ROLE_STATUS_TARGET.get(operator_role)
    if target_status != expected_target:
        log_exception(db, appointment_id, operator_id, 'unauthorized',
                      f'跨角色操作：角色{operator_role}无法设置状态{target_status}',
                      {'target_status': target_status, 'operator_role': operator_role})
        return {'success': False, 'errorCode': 'unauthorized', 'errorMessage': '无权限执行此操作'}

    current_idx = STATUS_FLOW.index(current_status) if current_status in STATUS_FLOW else -1
    target_idx = STATUS_FLOW.index(target_status) if target_status in STATUS_FLOW else -1

    if target_idx != current_idx + 1:
        log_exception(db, appointment_id, operator_id, 'status_conflict',
                      f'状态顺序错误：{current_status} -> {target_status}',
                      {'from_status': current_status, 'to_status': target_status})
        return {'success': False, 'errorCode': 'status_conflict', 'errorMessage': '不符合状态流转顺序'}

    if target_status == 'transferred':
        ev_cursor = db.execute(
            'SELECT COUNT(*) as count FROM evidences WHERE appointment_id = ? AND type IN (?, ?)',
            (appointment_id, 'arrival', 'no_show')
        )
        if ev_cursor.fetchone()['count'] == 0:
            log_exception(db, appointment_id, operator_id, 'missing_evidence',
                          '缺少到诊确认或爽约处理证据',
                          {'target_status': target_status})
            return {'success': False, 'errorCode': 'missing_evidence', 'errorMessage': '请先上传到诊确认或爽约处理证据'}

    if target_status == 'followed_up':
        track_cursor = db.execute(
            'SELECT COUNT(*) as count FROM appointment_tracks WHERE appointment_id = ?',
            (appointment_id,)
        )
        if track_cursor.fetchone()['count'] < 2:
            log_exception(db, appointment_id, operator_id, 'missing_evidence',
                          '前序轨迹不完整，需前台和医生均已处理',
                          {'target_status': target_status})
            return {'success': False, 'errorCode': 'missing_evidence', 'errorMessage': '前序处理轨迹不完整'}

    return {'success': True, 'current_status': current_status, 'current_version': current_version}

def verify_demo_password(password: str) -> bool:
    return password == DEMO_PASSWORD
