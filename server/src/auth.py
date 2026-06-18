import jwt
import datetime
from functools import wraps
from flask import request, jsonify, g
from config import Config
from src.database import get_db

def generate_token(user_id, username, role, name):
    payload = {
        'user_id': user_id,
        'username': username,
        'role': role,
        'name': name,
        'exp': datetime.datetime.utcnow() + datetime.timedelta(hours=Config.JWT_EXPIRATION_HOURS),
        'iat': datetime.datetime.utcnow()
    }
    return jwt.encode(payload, Config.SECRET_KEY, algorithm='HS256')

def decode_token(token):
    try:
        return jwt.decode(token, Config.SECRET_KEY, algorithms=['HS256'])
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = None
        auth_header = request.headers.get('Authorization')
        if auth_header and auth_header.startswith('Bearer '):
            token = auth_header.split(' ')[1]
        if not token:
            return jsonify({'error': '未提供认证令牌', 'code': 401}), 401
        data = decode_token(token)
        if not data:
            return jsonify({'error': '认证令牌无效或已过期', 'code': 401}), 401
        g.current_user = {
            'id': data['user_id'],
            'username': data['username'],
            'role': data['role'],
            'name': data['name']
        }
        return f(*args, **kwargs)
    return decorated

def role_required(*roles):
    def decorator(f):
        @wraps(f)
        @login_required
        def decorated(*args, **kwargs):
            if g.current_user['role'] not in roles:
                return jsonify({'error': f'权限不足，需要角色：{"/".join(roles)}', 'code': 403}), 403
            return f(*args, **kwargs)
        return decorated
    return decorator

def check_password_hash(hashed, plain):
    from werkzeug.security import check_password_hash as _check
    return _check(hashed, plain)

def generate_password_hash(plain):
    from werkzeug.security import generate_password_hash as _gen
    return _gen(plain)
