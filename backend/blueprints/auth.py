from flask import Blueprint, request, jsonify, session, g
from werkzeug.security import check_password_hash
from models import User
from utils import login_required

auth_bp = Blueprint('auth', __name__)


@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')

    if not username or not password:
        return jsonify({'success': False, 'error': '用户名和密码不能为空', 'error_code': 'missing_credentials'}), 400

    user = User.query.filter_by(username=username).first()
    if not user or not check_password_hash(user.password, password):
        return jsonify({'success': False, 'error': '用户名或密码错误', 'error_code': 'invalid_credentials'}), 401

    session['user_id'] = user.id

    return jsonify({
        'success': True,
        'data': {
            'user': user.to_dict(),
            'token': str(user.id)
        }
    })


@auth_bp.route('/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'success': True})


@auth_bp.route('/current', methods=['GET'])
@login_required
def get_current_user():
    return jsonify({
        'success': True,
        'data': g.current_user.to_dict()
    })


@auth_bp.route('/users', methods=['GET'])
@login_required
def get_users():
    role = request.args.get('role')
    query = User.query
    if role:
        query = query.filter_by(role=role)
    users = query.all()
    return jsonify({
        'success': True,
        'data': [u.to_dict() for u in users]
    })


@auth_bp.route('/roles', methods=['GET'])
def get_roles():
    return jsonify({
        'success': True,
        'data': [
            {'key': User.ROLE_COMMUNITY, 'name': '社区专干'},
            {'key': User.ROLE_STREET, 'name': '街道科员'},
            {'key': User.ROLE_LEADER, 'name': '分管领导'}
        ]
    })
