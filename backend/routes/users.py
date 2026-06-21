from flask import Blueprint, jsonify, request
from models import User
from routes.auth import token_required

users_bp = Blueprint('users', __name__, url_prefix='/api/users')


@users_bp.route('', methods=['GET'])
@token_required
def get_users(current_user):
    try:
        role = request.args.get('role')
        query = User.query
        if role:
            query = query.filter_by(role=role)
        users = query.order_by(User.id.asc()).all()
        return jsonify({
            'code': 200,
            'message': '获取成功',
            'data': [u.to_dict() for u in users]
        }), 200
    except Exception as e:
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500


@users_bp.route('/<int:user_id>', methods=['GET'])
@token_required
def get_user(current_user, user_id):
    try:
        user = User.query.get(user_id)
        if not user:
            return jsonify({'code': 404, 'message': '用户不存在', 'data': None}), 404
        return jsonify({
            'code': 200,
            'message': '获取成功',
            'data': user.to_dict()
        }), 200
    except Exception as e:
        return jsonify({'code': 500, 'message': f'服务器错误: {str(e)}', 'data': None}), 500
