from functools import wraps
from flask import request, jsonify, g
from models import User
from services import get_allowed_actions


def require_auth(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return jsonify({'error': '未登录，请先登录'}), 401

        token = auth_header.replace('Bearer ', '')
        user = User.query.filter_by(username=token).first()
        if not user:
            return jsonify({'error': '登录已过期，请重新登录'}), 401

        g.current_user = user
        return f(*args, **kwargs)

    return decorated


def require_role(*roles):
    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            if not hasattr(g, 'current_user') or not g.current_user:
                return jsonify({'error': '未登录，请先登录'}), 401

            if g.current_user.role not in roles:
                role_names = [User.ROLE_NAMES.get(r, r) for r in roles]
                return jsonify({
                    'error': f'权限不足，需要以下角色之一：{", ".join(role_names)}'
                }), 403

            return f(*args, **kwargs)

        return decorated

    return decorator


def get_current_user():
    return getattr(g, 'current_user', None)

