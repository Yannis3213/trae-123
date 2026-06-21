import datetime
import jwt
from functools import wraps
from flask import Blueprint, request, jsonify, current_app
from models import User

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')


def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = None
        if 'Authorization' in request.headers:
            auth_header = request.headers['Authorization']
            if auth_header.startswith('Bearer '):
                token = auth_header[7:]
        if not token:
            return jsonify({'code': 401, 'message': 'Token 缺失', 'data': None}), 401
        try:
            secret_key = current_app.config.get('SECRET_KEY', 'default-secret-key')
            data = jwt.decode(token, secret_key, algorithms=['HS256'])
            current_user = User.query.get(data['user_id'])
            if not current_user:
                return jsonify({'code': 401, 'message': '用户不存在', 'data': None}), 401
        except jwt.ExpiredSignatureError:
            return jsonify({'code': 401, 'message': 'Token 已过期', 'data': None}), 401
        except jwt.InvalidTokenError:
            return jsonify({'code': 401, 'message': 'Token 无效', 'data': None}), 401
        return f(current_user, *args, **kwargs)
    return decorated


@auth_bp.route('/login', methods=['POST'])
def login():
    try:
        data = request.get_json() or {}
        username = data.get('username', '').strip()
        password = data.get('password', '')

        if not username or not password:
            return jsonify({'code': 400, 'message': '用户名和密码不能为空', 'data': None}), 400

        user = User.query.filter_by(username=username).first()
        if not user:
            return jsonify({'code': 401, 'message': '用户名或密码错误', 'data': None}), 401

        if not user.check_password(password):
            return jsonify({'code': 401, 'message': '用户名或密码错误', 'data': None}), 401

        secret_key = current_app.config.get('SECRET_KEY', 'default-secret-key')
        token = jwt.encode({
            'user_id': user.id,
            'username': user.username,
            'role': user.role,
            'exp': datetime.datetime.utcnow() + datetime.timedelta(hours=24)
        }, secret_key, algorithm='HS256')

        if isinstance(token, bytes):
            token = token.decode('utf-8')

        return jsonify({
            'code': 200,
            'message': '登录成功',
            'data': {
                'token': token,
                'user': user.to_dict()
            }
        }), 200

    except Exception as e:
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500
