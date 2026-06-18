from flask import Blueprint, request, jsonify, g
from src.database import get_db
from src.auth import generate_token, check_password_hash, login_required

bp = Blueprint('auth', __name__)

@bp.route('/login', methods=['POST'])
def login():
    data = request.get_json(silent=True) or {}
    username = data.get('username', '').strip()
    password = data.get('password', '')
    if not username or not password:
        return jsonify({'error': '用户名和密码不能为空', 'code': 400}), 400
    conn = get_db()
    user = conn.execute('SELECT * FROM users WHERE username = ?', (username,)).fetchone()
    conn.close()
    if not user or not check_password_hash(user['password'], password):
        return jsonify({'error': '用户名或密码错误', 'code': 401}), 401
    token = generate_token(user['id'], user['username'], user['role'], user['name'])
    return jsonify({
        'code': 0,
        'message': '登录成功',
        'data': {
            'token': token,
            'user': {
                'id': user['id'],
                'username': user['username'],
                'name': user['name'],
                'role': user['role'],
                'department': user['department']
            }
        }
    })

@bp.route('/profile', methods=['GET'])
@login_required
def profile():
    return jsonify({
        'code': 0,
        'data': g.current_user
    })

@bp.route('/logout', methods=['POST'])
@login_required
def logout():
    return jsonify({'code': 0, 'message': '登出成功'})
