import functools
from datetime import datetime, timedelta
from flask import request, jsonify, current_app
from werkzeug.security import generate_password_hash, check_password_hash
import jwt

from app import db
from app.models import User, ImmuneRecord, Attachment, ProcessLog, AuditNote


STATUS_TRANSITIONS = {
    'pending_submit': ['pending_verify', 'abnormal'],
    'pending_verify': ['vet_pass', 'verify_reject', 'abnormal'],
    'vet_pass': ['pending_confirm', 'abnormal'],
    'verify_reject': ['pending_verify', 'abnormal'],
    'pending_confirm': ['confirm_pass', 'confirm_reject', 'abnormal'],
    'confirm_pass': ['abnormal'],
    'confirm_reject': ['pending_confirm', 'abnormal'],
    'abnormal': ['pending_submit', 'pending_verify', 'abnormal']
}

STATUS_HANDLER_ROLES = {
    'pending_submit': 'breeder',
    'pending_verify': 'vet',
    'vet_pass': 'vet',
    'verify_reject': 'breeder',
    'pending_confirm': 'manager',
    'confirm_pass': None,
    'confirm_reject': 'vet',
    'abnormal': None
}


def error_response(code, message, status_code=400):
    return jsonify({"success": False, "code": str(code), "error": message}), status_code


def success_response(data=None, message=None):
    resp = {"success": True, "code": "0", "data": data}
    if message:
        resp["message"] = message
    return jsonify(resp), 200


def hash_password(password):
    return generate_password_hash(password)


def verify_password(password_hash, password):
    return check_password_hash(password_hash, password)


def generate_token(user):
    payload = {
        'user_id': user.id,
        'username': user.username,
        'role': user.role,
        'name': user.name,
        'exp': datetime.now() + timedelta(hours=current_app.config['TOKEN_EXPIRE_HOURS'])
    }
    return jwt.encode(payload, current_app.config['SECRET_KEY'], algorithm='HS256')


def decode_token(token):
    try:
        payload = jwt.decode(token, current_app.config['SECRET_KEY'], algorithms=['HS256'])
        return payload
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None


def login_required(f):
    @functools.wraps(f)
    def decorated_function(*args, **kwargs):
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return error_response('401', '未登录或Token格式错误', 401)
        token = auth_header[7:]
        payload = decode_token(token)
        if not payload:
            return error_response('401', 'Token无效或已过期', 401)
        user = User.query.get(payload['user_id'])
        if not user:
            return error_response('401', '用户不存在', 401)
        request.current_user = user
        return f(*args, **kwargs)
    return decorated_function


def role_required(*roles):
    def decorator(f):
        @functools.wraps(f)
        @login_required
        def decorated_function(*args, **kwargs):
            user = request.current_user
            if user.role not in roles:
                return error_response('403', f'权限不足，需要角色: {", ".join(roles)}', 403)
            return f(*args, **kwargs)
        return decorated_function
    return decorator


def validate_status_transition(current_status, target_status, user_role, record_current_handler, user_id):
    if target_status == current_status:
        return False, '重复提交：目标状态与当前状态相同'
    if target_status not in STATUS_TRANSITIONS.get(current_status, []):
        return False, f'状态流转不合法：不允许从 {current_status} 变更到 {target_status}'
    
    allowed_role = STATUS_HANDLER_ROLES.get(current_status)
    if target_status == 'abnormal':
        if allowed_role and user_role != allowed_role and user_role != 'manager':
            return False, '越权操作：当前状态不允许标记异常'
    else:
        if allowed_role and user_role != allowed_role:
            return False, f'越权操作：当前状态需要角色 {allowed_role} 处理'
        if record_current_handler and record_current_handler != user_id:
            return False, '越权操作：您不是当前处理人'
    
    return True, None


def validate_required_evidence(record_id, target_status):
    if target_status in ['pending_verify']:
        attachments = Attachment.query.filter_by(
            record_id=record_id,
            type='record',
            evidence_type='inoculate_registry'
        ).all()
        if not attachments:
            return False, '缺少必填证据：必须上传接种登记附件'
    
    if target_status in ['vet_pass']:
        inoculate = Attachment.query.filter_by(
            record_id=record_id,
            type='record',
            evidence_type='inoculate_registry'
        ).all()
        if not inoculate:
            return False, '缺少必填证据：必须上传接种登记附件'
        recheck = Attachment.query.filter_by(
            record_id=record_id,
            type='recheck',
            evidence_type='abnormal_recheck'
        ).all()
        if not recheck:
            pass
    
    if target_status in ['confirm_pass']:
        inoculate = Attachment.query.filter_by(
            record_id=record_id,
            type='record',
            evidence_type='inoculate_registry'
        ).all()
        if not inoculate:
            return False, '缺少必填证据：必须上传接种登记附件'
    
    return True, None


def validate_version(record_version, submitted_version):
    if submitted_version is None:
        return False, '缺少版本号，请提交 version 字段'
    if record_version != int(submitted_version):
        return False, '版本冲突：数据已被他人修改，请刷新后重试'
    return True, None


def write_process_log(record_id, action, from_status, to_status, operator_id, operator_role, handler_after, comment=''):
    try:
        log = ProcessLog(
            record_id=record_id,
            action=action,
            from_status=from_status,
            to_status=to_status,
            operator=operator_id,
            operator_role=operator_role,
            handler_after=handler_after,
            comment=comment,
            ip=request.remote_addr if request else None
        )
        db.session.add(log)
        db.session.flush()
        return log.id
    except Exception:
        return None


def write_audit_note(record_id, auditor_id, auditor_role, audit_status, comment='', evidence_checked=0):
    try:
        note = AuditNote(
            record_id=record_id,
            auditor=auditor_id,
            auditor_role=auditor_role,
            audit_status=audit_status,
            comment=comment,
            evidence_checked=evidence_checked
        )
        db.session.add(note)
        db.session.flush()
        return note.id
    except Exception:
        return None


def get_next_handler(target_status):
    role = STATUS_HANDLER_ROLES.get(target_status)
    if not role:
        return None
    user = User.query.filter_by(role=role).first()
    return user.id if user else None


def generate_record_no():
    date_str = datetime.now().strftime('%Y%m%d')
    last = ImmuneRecord.query.filter(ImmuneRecord.record_no.like(f'IM-{date_str}-%')).order_by(ImmuneRecord.id.desc()).first()
    seq = 1
    if last:
        try:
            parts = last.record_no.split('-')
            seq = int(parts[-1]) + 1
        except (ValueError, IndexError):
            seq = 1
    return f'IM-{date_str}-{seq:04d}'


def generate_batch_no():
    return f'BATCH-{datetime.now().strftime("%Y%m%d%H%M%S")}'


def allowed_file(filename, allowed_extensions):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in allowed_extensions


def compute_allowed_actions(record, user, role_view=None):
    current_status = record.status
    user_role = role_view if role_view in ['breeder', 'vet', 'manager'] else user.role
    user_id = user.id
    allowed = []
    disallowed = []

    possible_targets = STATUS_TRANSITIONS.get(current_status, [])
    required_role = STATUS_HANDLER_ROLES.get(current_status)

    for target in possible_targets:
        reasons = []
        if target == current_status:
            reasons.append('重复提交：目标状态与当前状态相同')
        if required_role and user_role != required_role:
            if target == 'abnormal' and user_role == 'manager':
                pass
            else:
                reasons.append(f'需要角色 {required_role} 处理，当前视角角色为 {user_role}')
        if record.current_handler and record.current_handler != user_id:
            if target != 'abnormal' or user_role != 'manager':
                reasons.append(f'您（ID:{user_id}）不是当前处理人（ID:{record.current_handler}）')
        ok_ev, ev_err = validate_required_evidence(record.id, target)
        if not ok_ev:
            reasons.append(ev_err)

        action_labels = {
            'pending_verify': '提交核验',
            'vet_pass': '核验通过',
            'verify_reject': '核验退回',
            'pending_confirm': '进入待确认',
            'confirm_pass': '确认通过',
            'confirm_reject': '确认退回',
            'abnormal': '标记异常',
            'pending_submit': '重新提交',
        }
        entry = {
            'target_status': target,
            'label': action_labels.get(target, target),
            'allowed': len(reasons) == 0,
            'reasons': reasons if reasons else None
        }
        if reasons:
            disallowed.append(entry)
        else:
            allowed.append(entry)

    return allowed, disallowed


def paginate_query(query, page, page_size):
    page = max(1, int(page or 1))
    page_size = max(1, min(100, int(page_size or 20)))
    total = query.count()
    items = query.offset((page - 1) * page_size).limit(page_size).all()
    return items, total, page, page_size
