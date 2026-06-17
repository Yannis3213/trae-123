import os
import uuid
from datetime import datetime, timedelta
from flask import Flask, request, jsonify, g
from flask_cors import CORS
from database import get_db, close_db, init_db, calculate_warning_level, get_evidence_summary, row_to_dict, normalize_time, times_equal
from middleware import auth_required, generate_token, validate_status_transition, log_exception, verify_demo_password, STATUS_FLOW, EVIDENCE_ROLE_PERMISSIONS

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "http://localhost:3006"}})

app.teardown_appcontext(close_db)

FRONT_PORT = 3006
BACK_PORT = 8006

HANDLER_NEXT = {
    'pending_assign': 'u002',
    'transferred': 'u003',
    'followed_up': 'u003',
}

ACTION_LABELS = {
    'pending_assign': '维护入口数据',
    'transferred': '核对预约信息',
    'followed_up': '确认处理结果',
}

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

@app.route('/api/appointments', methods=['POST'])
@auth_required
def create_appointment():
    user = g.user
    if user['role'] != 'front_desk':
        return jsonify({'error': '仅前台顾问可创建预约记录'}), 403

    data = request.get_json()
    patient_name = data.get('patient_name', '').strip()
    patient_phone = data.get('patient_phone', '').strip()
    appointment_time = data.get('appointment_time', '').strip()
    deadline = data.get('deadline', '').strip()
    schedule_evidence_name = data.get('schedule_evidence_name', '').strip()
    remark = data.get('remark', '').strip()

    if not patient_name or not patient_phone or not appointment_time:
        return jsonify({'error': '患者姓名、电话和预约时间不能为空'}), 400

    if not deadline:
        deadline = (datetime.fromisoformat(appointment_time.replace('T', ' ')) + timedelta(days=7)).strftime('%Y-%m-%d %H:%M:%S')
    
    appointment_time = normalize_time(appointment_time)
    deadline = normalize_time(deadline)

    if not schedule_evidence_name:
        return jsonify({'error': '创建预约记录必须上传预约排班证据'}), 400

    db = get_db()
    apt_id = f"a{uuid.uuid4().hex[:6]}"

    db.execute('''
        INSERT INTO appointments (id, patient_name, patient_phone, appointment_time, status, current_handler_id, deadline)
        VALUES (?, ?, ?, ?, 'pending_assign', ?, ?)
    ''', (apt_id, patient_name, patient_phone, appointment_time, user['user_id'], deadline))

    track_id = str(uuid.uuid4())
    db.execute('''
        INSERT INTO appointment_tracks (id, appointment_id, operator_id, operator_role, action, from_status, to_status, remark)
        VALUES (?, ?, ?, ?, ?, NULL, 'pending_assign', ?)
    ''', (track_id, apt_id, user['user_id'], user['role'], '维护入口数据', remark or '录入患者信息和预约排班'))

    evidence_id = str(uuid.uuid4())
    db.execute('''
        INSERT INTO evidences (id, appointment_id, type, name, url, uploaded_by)
        VALUES (?, ?, 'schedule', ?, ?, ?)
    ''', (evidence_id, apt_id, schedule_evidence_name, f'/uploads/{evidence_id}.png', user['user_id']))

    db.commit()

    cursor = db.execute('''
        SELECT a.*, u.name as handler_name
        FROM appointments a
        LEFT JOIN users u ON a.current_handler_id = u.id
        WHERE a.id = ?
    ''', (apt_id,))
    new_apt = cursor.fetchone()

    result = {
        'id': new_apt['id'],
        'patientName': new_apt['patient_name'],
        'patientPhone': new_apt['patient_phone'],
        'appointmentTime': new_apt['appointment_time'],
        'status': new_apt['status'],
        'currentHandler': new_apt['handler_name'] or '',
        'currentHandlerId': new_apt['current_handler_id'],
        'warningLevel': calculate_warning_level(new_apt['deadline']),
        'deadline': new_apt['deadline'],
        'createdAt': new_apt['created_at'],
        'updatedAt': new_apt['updated_at'],
        'version': new_apt['version'],
        'scheduleEvidence': get_evidence_summary(db, new_apt['id'], 'schedule'),
        'arrivalEvidence': get_evidence_summary(db, new_apt['id'], 'arrival'),
        'noShowEvidence': get_evidence_summary(db, new_apt['id'], 'no_show')
    }

    return jsonify({
        'success': True,
        'id': apt_id,
        'message': '预约记录创建成功',
        'appointment': result
    }), 201

@app.route('/api/appointments/<appointment_id>', methods=['PUT'])
@auth_required
def update_appointment(appointment_id):
    user = g.user
    if user['role'] != 'front_desk':
        return jsonify({'error': '仅前台顾问可修改预约记录'}), 403

    db = get_db()
    cursor = db.execute('SELECT status, version, patient_name, patient_phone, appointment_time, deadline FROM appointments WHERE id = ?', (appointment_id,))
    apt = cursor.fetchone()
    if not apt:
        return jsonify({'error': '预约记录不存在'}), 404

    if apt['status'] != 'pending_assign':
        return jsonify({'error': '仅待分派状态的记录可修改'}), 400

    data = request.get_json()
    patient_name = data.get('patient_name')
    patient_phone = data.get('patient_phone')
    appointment_time = data.get('appointment_time')
    deadline = data.get('deadline')
    version = data.get('version')

    if version is not None and version != apt['version']:
        return jsonify({'error': '数据版本冲突，请刷新后重试'}), 409

    old_values = {
        'patient_name': apt['patient_name'],
        'patient_phone': apt['patient_phone'],
        'appointment_time': apt['appointment_time'],
        'deadline': apt['deadline'],
    }
    new_values = {
        'patient_name': patient_name,
        'patient_phone': patient_phone,
        'appointment_time': appointment_time,
        'deadline': deadline,
    }

    field_labels = {
        'patient_name': '患者姓名',
        'patient_phone': '联系电话',
        'appointment_time': '预约时间',
        'deadline': '截止时间',
    }

    updates = []
    params = []
    changed_fields = []

    for field in ['patient_name', 'patient_phone', 'appointment_time', 'deadline']:
        new_val = new_values.get(field)
        if new_val is not None:
            if field in ['appointment_time', 'deadline']:
                has_change = not times_equal(old_values[field], new_val)
                if has_change:
                    old_display = normalize_time(old_values[field])
                    new_display = normalize_time(new_val)
                    if old_display.endswith(':00') or new_display.endswith(':00'):
                        old_display = old_display[:16]
                        new_display = new_display[:16]
                    updates.append(f'{field} = ?')
                    params.append(normalize_time(new_val))
                    changed_fields.append(f'{field_labels[field]}: {old_display} → {new_display}')
            else:
                has_change = new_val != old_values[field]
                if has_change:
                    updates.append(f'{field} = ?')
                    params.append(new_val)
                    changed_fields.append(f'{field_labels[field]}: {old_values[field]} → {new_val}')

    if not updates:
        cursor = db.execute('''
            SELECT a.*, u.name as handler_name
            FROM appointments a
            LEFT JOIN users u ON a.current_handler_id = u.id
            WHERE a.id = ?
        ''', (appointment_id,))
        current_apt = cursor.fetchone()
        result = {
            'id': current_apt['id'],
            'patientName': current_apt['patient_name'],
            'patientPhone': current_apt['patient_phone'],
            'appointmentTime': current_apt['appointment_time'],
            'status': current_apt['status'],
            'currentHandler': current_apt['handler_name'] or '',
            'currentHandlerId': current_apt['current_handler_id'],
            'warningLevel': calculate_warning_level(current_apt['deadline']),
            'deadline': current_apt['deadline'],
            'createdAt': current_apt['created_at'],
            'updatedAt': current_apt['updated_at'],
            'version': current_apt['version'],
            'scheduleEvidence': get_evidence_summary(db, current_apt['id'], 'schedule'),
            'arrivalEvidence': get_evidence_summary(db, current_apt['id'], 'arrival'),
            'noShowEvidence': get_evidence_summary(db, current_apt['id'], 'no_show')
        }
        return jsonify({'success': True, 'message': '无变更内容', 'updated': False, 'appointment': result})

    updates.append('version = version + 1')
    updates.append("updated_at = datetime('now')")
    params.append(appointment_id)
    db.execute(f"UPDATE appointments SET {', '.join(updates)} WHERE id = ?", params)

    track_remark = '; '.join(changed_fields) if changed_fields else '更新预约信息'
    db.execute('''
        INSERT INTO appointment_tracks
        (id, appointment_id, operator_id, operator_role, action, from_status, to_status, remark)
        VALUES (?, ?, ?, ?, ?, NULL, NULL, ?)
    ''', (
        str(uuid.uuid4()),
        appointment_id,
        user['user_id'],
        user['role'],
        '维护入口数据',
        track_remark
    ))

    db.commit()

    cursor = db.execute('''
        SELECT a.*, u.name as handler_name
        FROM appointments a
        LEFT JOIN users u ON a.current_handler_id = u.id
        WHERE a.id = ?
    ''', (appointment_id,))
    updated_apt = cursor.fetchone()

    result = {
        'id': updated_apt['id'],
        'patientName': updated_apt['patient_name'],
        'patientPhone': updated_apt['patient_phone'],
        'appointmentTime': updated_apt['appointment_time'],
        'status': updated_apt['status'],
        'currentHandler': updated_apt['handler_name'] or '',
        'currentHandlerId': updated_apt['current_handler_id'],
        'warningLevel': calculate_warning_level(updated_apt['deadline']),
        'deadline': updated_apt['deadline'],
        'createdAt': updated_apt['created_at'],
        'updatedAt': updated_apt['updated_at'],
        'version': updated_apt['version'],
        'scheduleEvidence': get_evidence_summary(db, updated_apt['id'], 'schedule'),
        'arrivalEvidence': get_evidence_summary(db, updated_apt['id'], 'arrival'),
        'noShowEvidence': get_evidence_summary(db, updated_apt['id'], 'no_show')
    }

    return jsonify({'success': True, 'message': '预约记录更新成功', 'updated': True, 'changes': changed_fields, 'appointment': result})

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

    next_handler = HANDLER_NEXT.get(target_status, user['user_id'])
    action_label = ACTION_LABELS.get(target_status, '状态变更')

    db.execute('''
        UPDATE appointments
        SET status = ?, current_handler_id = ?, version = ?, updated_at = ?
        WHERE id = ?
    ''', (
        target_status,
        next_handler,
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
        action_label,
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
    items = data.get('items', [])
    remark = data.get('remark', '')

    user = g.user
    db = get_db()

    results = []

    for item in items:
        apt_id = item.get('id')
        version = item.get('version')
        try:
            validation = validate_status_transition(
                db, apt_id, target_status,
                user['role'], user['user_id'], version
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
            next_handler = HANDLER_NEXT.get(target_status, user['user_id'])
            action_label = ACTION_LABELS.get(target_status, '状态变更')

            db.execute('''
                UPDATE appointments
                SET status = ?, current_handler_id = ?, version = ?, updated_at = ?
                WHERE id = ?
            ''', (
                target_status,
                next_handler,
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
                action_label,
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
            log_exception(db, apt_id, user['user_id'], 'system_error', str(e), data)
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
    allowed_types = EVIDENCE_ROLE_PERMISSIONS.get(user['role'], [])
    if evidence_type not in allowed_types:
        return jsonify({'error': f'角色{user["role"]}无权上传{evidence_type}类型证据'}), 403

    db = get_db()

    cursor = db.execute('SELECT id, status FROM appointments WHERE id = ?', (appointment_id,))
    apt = cursor.fetchone()
    if not apt:
        return jsonify({'error': '预约记录不存在'}), 404

    if user['role'] == 'front_desk' and apt['status'] != 'pending_assign':
        return jsonify({'error': '前台顾问仅能在待分派状态上传证据'}), 403

    if user['role'] == 'dentist' and apt['status'] != 'pending_assign':
        return jsonify({'error': '口腔医生仅能在待分派状态上传到诊/爽约证据'}), 403

    evidence_id = str(uuid.uuid4())
    type_labels = {'schedule': '预约排班', 'arrival': '到诊确认', 'no_show': '爽约处理', 'other': '其他证据'}
    action_label = f'上传{type_labels.get(evidence_type, "证据")}'

    db.execute('''
        INSERT INTO evidences (id, appointment_id, type, name, url, uploaded_by)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', (
        evidence_id,
        appointment_id,
        evidence_type,
        name,
        url or f'/uploads/{evidence_id}.bin',
        user['user_id']
    ))

    db.execute('''
        INSERT INTO appointment_tracks
        (id, appointment_id, operator_id, operator_role, action, from_status, to_status, remark)
        VALUES (?, ?, ?, ?, ?, NULL, NULL, ?)
    ''', (
        str(uuid.uuid4()),
        appointment_id,
        user['user_id'],
        user['role'],
        action_label,
        name
    ))

    db.commit()

    return jsonify({'success': True, 'id': evidence_id, 'message': '证据上传成功'})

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

    track_cursor = db.execute('''
        SELECT operator_role, COUNT(*) as count
        FROM appointment_tracks
        GROUP BY operator_role
    ''')
    track_counts = {row['operator_role']: row['count'] for row in track_cursor.fetchall()}

    track_action_cursor = db.execute('''
        SELECT action, COUNT(*) as count
        FROM appointment_tracks
        GROUP BY action
    ''')
    action_counts = {row['action']: row['count'] for row in track_action_cursor.fetchall()}

    evidence_cursor = db.execute('''
        SELECT type, COUNT(*) as count
        FROM evidences
        GROUP BY type
    ''')
    evidence_counts = {row['type']: row['count'] for row in evidence_cursor.fetchall()}

    exception_cursor = db.execute('''
        SELECT error_type, COUNT(*) as count
        FROM exception_logs
        GROUP BY error_type
    ''')
    exception_counts = {row['error_type']: row['count'] for row in exception_cursor.fetchall()}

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
                timeout_responsibilities[handler] = {'role': row['role'], 'count': 0, 'approaching': 0, 'overdue': 0}
            timeout_responsibilities[handler]['count'] += 1
            if level == 'approaching':
                timeout_responsibilities[handler]['approaching'] += 1
            else:
                timeout_responsibilities[handler]['overdue'] += 1

    return jsonify({
        'statusCounts': {
            'pending_assign': status_counts.get('pending_assign', 0),
            'transferred': status_counts.get('transferred', 0),
            'followed_up': status_counts.get('followed_up', 0)
        },
        'roleCounts': track_counts,
        'actionCounts': action_counts,
        'evidenceCounts': evidence_counts,
        'exceptionCounts': exception_counts,
        'warningCounts': warning_counts,
        'timeoutResponsibilities': timeout_responsibilities
    })

if __name__ == '__main__':
    if not os.path.exists(os.path.join(os.path.dirname(__file__), 'app.db')):
        init_db()
    app.run(host='0.0.0.0', port=BACK_PORT, debug=True)
