import os
import uuid
from datetime import datetime
from flask import Flask, request, jsonify, g
from flask_cors import CORS
from database import get_db, close_db, init_db, calculate_warning_level, get_evidence_summary, row_to_dict
from middleware import auth_required, generate_token, validate_status_transition, log_exception, verify_demo_password, STATUS_FLOW

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "http://localhost:3006"}})

app.teardown_appcontext(close_db)

FRONT_PORT = 3006
BACK_PORT = 8006

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')
    
    if not verify_demo_password(password):
        return jsonify({'error': '密码错误，演示密码为 123456'}), 401
    
    db = get_db()
    cursor = db.execute('SELECT id, name, role FROM users WHERE username = ?', (username,))
    user = cursor.fetchone()
    
    if not user:
        return jsonify({'error': '用户不存在'}), 404
    
    token = generate_token(user['id'], user['role'], user['name'])
    
    return jsonify({
        'token': token,
        'user': {
            'id': user['id'],
            'name': user['name'],
            'role': user['role']
        }
    })

@app.route('/api/appointments', methods=['GET'])
@auth_required
def get_appointments():
    db = get_db()
    status = request.args.get('status')
    handler = request.args.get('handler')
    
    query = '''
        SELECT a.*, u.name as handler_name 
        FROM appointments a 
        LEFT JOIN users u ON a.current_handler_id = u.id
        WHERE 1=1
    '''
    params = []
    
    if status:
        query += ' AND a.status = ?'
        params.append(status)
    if handler:
        query += ' AND a.current_handler_id = ?'
        params.append(handler)
    
    query += ' ORDER BY a.created_at DESC'
    
    cursor = db.execute(query, params)
    appointments = cursor.fetchall()
    
    result = []
    for apt in appointments:
        apt_dict = {
            'id': apt['id'],
            'patientName': apt['patient_name'],
            'patientPhone': apt['patient_phone'],
            'appointmentTime': apt['appointment_time'],
            'status': apt['status'],
            'currentHandler': apt['handler_name'] or '',
            'currentHandlerId': apt['current_handler_id'],
            'warningLevel': calculate_warning_level(apt['deadline']),
            'deadline': apt['deadline'],
            'createdAt': apt['created_at'],
            'updatedAt': apt['updated_at'],
            'version': apt['version'],
            'scheduleEvidence': get_evidence_summary(db, apt['id'], 'schedule'),
            'arrivalEvidence': get_evidence_summary(db, apt['id'], 'arrival'),
            'noShowEvidence': get_evidence_summary(db, apt['id'], 'no_show')
        }
        result.append(apt_dict)
    
    return jsonify(result)

@app.route('/api/appointments/<appointment_id>', methods=['GET'])
@auth_required
def get_appointment_detail(appointment_id):
    db = get_db()
    
    cursor = db.execute('''
        SELECT a.*, u.name as handler_name 
        FROM appointments a 
        LEFT JOIN users u ON a.current_handler_id = u.id
        WHERE a.id = ?
    ''', (appointment_id,))
    apt = cursor.fetchone()
    
    if not apt:
        return jsonify({'error': '预约记录不存在'}), 404
    
    track_cursor = db.execute('''
        SELECT t.*, u.name as operator_name 
        FROM appointment_tracks t
        LEFT JOIN users u ON t.operator_id = u.id
        WHERE t.appointment_id = ?
        ORDER BY t.created_at ASC
    ''', (appointment_id,))
    tracks = track_cursor.fetchall()
    
    ev_cursor = db.execute('''
        SELECT e.*, u.name as uploader_name
        FROM evidences e
        LEFT JOIN users u ON e.uploaded_by = u.id
        WHERE e.appointment_id = ?
        ORDER BY e.created_at DESC
    ''', (appointment_id,))
    evidences = ev_cursor.fetchall()
    
    result = {
        'id': apt['id'],
        'patientName': apt['patient_name'],
        'patientPhone': apt['patient_phone'],
        'appointmentTime': apt['appointment_time'],
        'status': apt['status'],
        'currentHandler': apt['handler_name'] or '',
        'currentHandlerId': apt['current_handler_id'],
        'warningLevel': calculate_warning_level(apt['deadline']),
        'deadline': apt['deadline'],
        'createdAt': apt['created_at'],
        'updatedAt': apt['updated_at'],
        'version': apt['version'],
        'scheduleEvidence': get_evidence_summary(db, apt['id'], 'schedule'),
        'arrivalEvidence': get_evidence_summary(db, apt['id'], 'arrival'),
        'noShowEvidence': get_evidence_summary(db, apt['id'], 'no_show'),
        'tracks': [{
            'id': t['id'],
            'appointmentId': t['appointment_id'],
            'operatorId': t['operator_id'],
            'operatorName': t['operator_name'] or '',
            'operatorRole': t['operator_role'],
            'action': t['action'],
            'fromStatus': t['from_status'],
            'toStatus': t['to_status'],
            'remark': t['remark'] or '',
            'createdAt': t['created_at']
        } for t in tracks],
        'evidences': [{
            'id': e['id'],
            'appointmentId': e['appointment_id'],
            'type': e['type'],
            'name': e['name'],
            'url': e['url'],
            'uploadedBy': e['uploader_name'] or '',
            'createdAt': e['created_at']
        } for e in evidences]
    }
    
    return jsonify(result)

@app.route('/api/appointments/<appointment_id>/status', methods=['POST'])
@auth_required
def update_status(appointment_id):
    data = request.get_json()
    target_status = data.get('status')
    remark = data.get('remark', '')
    version = data.get('version')
    
    user = g.user
    db = get_db()
    
    validation = validate_status_transition(
        db, appointment_id, target_status, 
        user['role'], user['user_id'], version
    )
    
    if not validation['success']:
        return jsonify({
            'success': False,
            'errorCode': validation.get('errorCode'),
            'errorMessage': validation.get('errorMessage')
        }), 400
    
    current_status = validation['current_status']
    current_version = validation['current_version']
    
    handler_map = {
        'pending_assign': 'u002',
        'transferred': 'u003',
        'followed_up': 'u003'
    }
    
    action_map = {
        'pending_assign': '创建预约记录',
        'transferred': '核对预约信息',
        'followed_up': '确认处理结果'
    }
    
    db.execute('''
        UPDATE appointments 
        SET status = ?, current_handler_id = ?, version = ?, updated_at = ?
        WHERE id = ?
    ''', (
        target_status, 
        handler_map.get(target_status, user['user_id']),
        current_version + 1,
        datetime.now().isoformat(),
        appointment_id
    ))
    
    db.execute('''
        INSERT INTO appointment_tracks 
        (id, appointment_id, operator_id, operator_role, action, from_status, to_status, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ''', (
        str(uuid.uuid4()),
        appointment_id,
        user['user_id'],
        user['role'],
        action_map.get(target_status, '状态变更'),
        current_status,
        target_status,
        remark
    ))
    
    db.commit()
    
    return jsonify({'success': True, 'message': '状态更新成功'})

@app.route('/api/appointments/batch/status', methods=['POST'])
@auth_required
def batch_update_status():
    data = request.get_json()
    target_status = data.get('status')
    appointment_ids = data.get('ids', [])
    remark = data.get('remark', '')
    
    user = g.user
    db = get_db()
    
    results = []
    
    for apt_id in appointment_ids:
        try:
            validation = validate_status_transition(
                db, apt_id, target_status, 
                user['role'], user['user_id']
            )
            
            if not validation['success']:
                results.append({
                    'appointmentId': apt_id,
                    'success': False,
                    'errorCode': validation.get('errorCode'),
                    'errorMessage': validation.get('errorMessage')
                })
                continue
            
            current_status = validation['current_status']
            current_version = validation['current_version']
            
            handler_map = {
                'pending_assign': 'u002',
                'transferred': 'u003',
                'followed_up': 'u003'
            }
            
            action_map = {
                'pending_assign': '创建预约记录',
                'transferred': '核对预约信息',
                'followed_up': '确认处理结果'
            }
            
            db.execute('''
                UPDATE appointments 
                SET status = ?, current_handler_id = ?, version = ?, updated_at = ?
                WHERE id = ?
            ''', (
                target_status, 
                handler_map.get(target_status, user['user_id']),
                current_version + 1,
                datetime.now().isoformat(),
                apt_id
            ))
            
            db.execute('''
                INSERT INTO appointment_tracks 
                (id, appointment_id, operator_id, operator_role, action, from_status, to_status, remark)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ''', (
                str(uuid.uuid4()),
                apt_id,
                user['user_id'],
                user['role'],
                action_map.get(target_status, '状态变更'),
                current_status,
                target_status,
                remark
            ))
            
            db.commit()
            results.append({
                'appointmentId': apt_id,
                'success': True
            })
            
        except Exception as e:
            log_exception(db, apt_id, user['user_id'], 'batch_error', str(e), data)
            db.rollback()
            results.append({
                'appointmentId': apt_id,
                'success': False,
                'errorCode': 'system_error',
                'errorMessage': f'系统错误：{str(e)}'
            })
    
    return jsonify(results)

@app.route('/api/appointments/<appointment_id>/evidence', methods=['POST'])
@auth_required
def upload_evidence(appointment_id):
    data = request.get_json()
    evidence_type = data.get('type')
    name = data.get('name')
    url = data.get('url')
    
    if evidence_type not in ['schedule', 'arrival', 'no_show', 'other']:
        return jsonify({'error': '无效的证据类型'}), 400
    
    user = g.user
    db = get_db()
    
    cursor = db.execute('SELECT id FROM appointments WHERE id = ?', (appointment_id,))
    if not cursor.fetchone():
        return jsonify({'error': '预约记录不存在'}), 404
    
    db.execute('''
        INSERT INTO evidences (id, appointment_id, type, name, url, uploaded_by)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', (
        str(uuid.uuid4()),
        appointment_id,
        evidence_type,
        name,
        url,
        user['user_id']
    ))
    
    db.commit()
    
    return jsonify({'success': True, 'message': '证据上传成功'})

@app.route('/api/appointments/<appointment_id>/exceptions', methods=['GET'])
@auth_required
def get_exceptions(appointment_id):
    db = get_db()
    
    cursor = db.execute('''
        SELECT e.*, u.name as operator_name
        FROM exception_logs e
        LEFT JOIN users u ON e.operator_id = u.id
        WHERE e.appointment_id = ?
        ORDER BY e.created_at DESC
    ''', (appointment_id,))
    exceptions = cursor.fetchall()
    
    return jsonify([{
        'id': e['id'],
        'appointmentId': e['appointment_id'],
        'operatorId': e['operator_id'],
        'operatorName': e['operator_name'] or '',
        'errorType': e['error_type'],
        'errorMessage': e['error_message'],
        'requestData': e['request_data'] or '',
        'createdAt': e['created_at']
    } for e in exceptions])

@app.route('/api/statistics', methods=['GET'])
@auth_required
def get_statistics():
    db = get_db()
    
    status_cursor = db.execute('''
        SELECT status, COUNT(*) as count 
        FROM appointments 
        GROUP BY status
    ''')
    status_counts = {row['status']: row['count'] for row in status_cursor.fetchall()}
    
    role_cursor = db.execute('''
        SELECT u.role, COUNT(*) as count
        FROM appointments a
        JOIN users u ON a.current_handler_id = u.id
        GROUP BY u.role
    ''')
    role_counts = {row['role']: row['count'] for row in role_cursor.fetchall()}
    
    warning_counts = {'normal': 0, 'approaching': 0, 'overdue': 0}
    all_cursor = db.execute('SELECT deadline FROM appointments')
    for row in all_cursor.fetchall():
        level = calculate_warning_level(row['deadline'])
        warning_counts[level] += 1
    
    timeout_responsibilities = {}
    timeout_cursor = db.execute('''
        SELECT a.id, a.deadline, u.name as handler_name, u.role
        FROM appointments a
        JOIN users u ON a.current_handler_id = u.id
    ''')
    for row in timeout_cursor.fetchall():
        level = calculate_warning_level(row['deadline'])
        if level in ['approaching', 'overdue']:
            handler = row['handler_name']
            if handler not in timeout_responsibilities:
                timeout_responsibilities[handler] = {'role': row['role'], 'count': 0}
            timeout_responsibilities[handler]['count'] += 1
    
    return jsonify({
        'statusCounts': {
            'pending_assign': status_counts.get('pending_assign', 0),
            'transferred': status_counts.get('transferred', 0),
            'followed_up': status_counts.get('followed_up', 0)
        },
        'roleCounts': role_counts,
        'warningCounts': warning_counts,
        'timeoutResponsibilities': timeout_responsibilities
    })

if __name__ == '__main__':
    if not os.path.exists(os.path.join(os.path.dirname(__file__), 'app.db')):
        init_db()
    app.run(host='0.0.0.0', port=BACK_PORT, debug=True)
