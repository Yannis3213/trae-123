from flask import Blueprint, request
from app import db
from app.models import User
from app.utils import (
    login_required, role_required, hash_password, verify_password,
    generate_token, error_response, success_response
)

auth_bp = Blueprint('auth', __name__)


@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json()
    if not data:
        return error_response('400', '请求参数不能为空')
    username = data.get('username', '').strip()
    password = data.get('password', '').strip()
    if not username or not password:
        return error_response('400', '用户名和密码不能为空')
    user = User.query.filter_by(username=username).first()
    if not user:
        return error_response('401', '用户名或密码错误', 401)
    if not verify_password(user.password_hash, password):
        return error_response('401', '用户名或密码错误', 401)
    token = generate_token(user)
    return success_response({
        'token': token,
        'user': user.to_dict()
    })


@auth_bp.route('/me', methods=['GET'])
@login_required
def me():
    user = request.current_user
    return success_response(user.to_dict())


@auth_bp.route('/register', methods=['POST'])
@role_required('manager')
def register():
    data = request.get_json()
    username = data.get('username', '').strip()
    password = data.get('password', '').strip()
    role = data.get('role', '').strip()
    name = data.get('name', '').strip()
    if not username or not password or not role or not name:
        return error_response('400', '缺少必填字段')
    if role not in ['breeder', 'vet', 'manager']:
        return error_response('400', '角色无效')
    if User.query.filter_by(username=username).first():
        return error_response('400', '用户名已存在')
    user = User(
        username=username,
        password_hash=hash_password(password),
        role=role,
        name=name
    )
    db.session.add(user)
    db.session.commit()
    return success_response(user.to_dict(), '注册成功')


@auth_bp.route('/users', methods=['GET'])
@role_required('manager')
def list_users():
    users = User.query.all()
    return success_response([u.to_dict() for u in users])
