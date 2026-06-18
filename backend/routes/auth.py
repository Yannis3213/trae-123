import secrets
from datetime import datetime, timedelta
from functools import wraps
from flask import Blueprint, request, jsonify, g
from models import db, User

auth_bp = Blueprint('auth', __name__)

tokens = {}
TOKEN_TTL_HOURS = 12


def token_required(allowed_roles=None):
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            token = request.headers.get('Authorization')
            if not token:
                return jsonify({'error': 'Unauthorized', 'message': '缺少Token'}), 401
            token = token.replace('Bearer ', '')
            token_info = tokens.get(token)
            if not token_info:
                return jsonify({'error': 'Unauthorized', 'message': 'Token无效'}), 401
            if datetime.utcnow() > token_info['expires_at']:
                del tokens[token]
                return jsonify({'error': 'Unauthorized', 'message': 'Token已过期'}), 401
            user = User.query.get(token_info['user_id'])
            if not user:
                return jsonify({'error': 'Unauthorized', 'message': '用户不存在'}), 401
            if allowed_roles and user.role not in allowed_roles:
                return jsonify({'error': 'Forbidden', 'message': '该角色无权访问'}), 403
            g.current_user = user
            g.current_token = token
            return f(*args, **kwargs)
        return decorated_function
    return decorator


@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    username = data.get('username', '').strip()
    password = data.get('password', '')
    if not username or not password:
        return jsonify({'error': 'Bad Request', 'message': '请输入账号和密码'}), 400
    user = User.query.filter_by(username=username).first()
    if not user or not user.check_password(password):
        return jsonify({'error': 'Unauthorized', 'message': '账号或密码错误'}), 401

    existing_token = None
    for t, info in tokens.items():
        if info['user_id'] == user.id:
            existing_token = t
            break
    if existing_token and datetime.utcnow() < tokens[existing_token]['expires_at']:
        token = existing_token
    else:
        token = secrets.token_hex(32)
        tokens[token] = {
            'user_id': user.id,
            'created_at': datetime.utcnow(),
            'expires_at': datetime.utcnow() + timedelta(hours=TOKEN_TTL_HOURS)
        }

    return jsonify({
        'token': token,
        'user': user.to_dict(),
        'expires_at': tokens[token]['expires_at'].isoformat()
    })


@auth_bp.route('/logout', methods=['POST'])
@token_required()
def logout():
    token = g.current_token
    if token in tokens:
        del tokens[token]
    return jsonify({'status': 'ok', 'message': '已退出登录'})


@auth_bp.route('/me', methods=['GET'])
@token_required()
def me():
    user = g.current_user
    data = user.to_dict()
    role_permissions = {
        'meeting_registrar': {
            'can_create': True,
            'can_correct': True,
            'can_sign_off': False,
            'can_review': False,
            'can_archive': False,
            'can_return': False,
            'handles_statuses': ['exception_return'],
            'handles_roles': ['meeting_registrar']
        },
        'meeting_auditor': {
            'can_create': False,
            'can_correct': False,
            'can_sign_off': True,
            'can_review': False,
            'can_archive': False,
            'can_return': True,
            'handles_statuses': ['pending_sign', 'exception_return'],
            'handles_roles': ['meeting_auditor']
        },
        'group_reviewer': {
            'can_create': False,
            'can_correct': False,
            'can_sign_off': False,
            'can_review': True,
            'can_archive': True,
            'can_return': True,
            'handles_statuses': ['pending_sign', 'signed_completed'],
            'handles_roles': ['group_reviewer']
        }
    }
    data['permissions'] = role_permissions.get(user.role, {})
    return jsonify(data)


@auth_bp.route('/users', methods=['GET'])
@token_required()
def list_users():
    users = User.query.order_by(User.role, User.id).all()
    return jsonify([u.to_dict() for u in users])
