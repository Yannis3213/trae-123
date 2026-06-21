import os
from flask import Flask, jsonify
from flask_cors import CORS
from dotenv import load_dotenv

from models import db
from routes import auth_bp, users_bp, tickets_bp

load_dotenv()


def create_app():
    app = Flask(__name__)

    app.config['SECRET_KEY'] = os.getenv('SECRET_KEY', 'demand-tracking-secret-key-2026')
    db_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'demand_tracking.db')
    app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv(
        'DATABASE_URL',
        f'sqlite:///{db_path}'
    )
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    app.config['JSON_AS_ASCII'] = False

    CORS(app, resources={
        r"/api/*": {
            "origins": [
                "http://localhost:3005",
                "http://127.0.0.1:3005"
            ],
            "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
            "allow_headers": ["Content-Type", "Authorization", "X-Requested-With"],
            "expose_headers": ["Content-Type", "Authorization"],
            "supports_credentials": True,
            "max_age": 3600
        }
    })

    db.init_app(app)

    app.register_blueprint(auth_bp)
    app.register_blueprint(users_bp)
    app.register_blueprint(tickets_bp)

    @app.route('/api/health', methods=['GET'])
    def health_check():
        return jsonify({
            'code': 200,
            'message': '服务运行正常',
            'data': {
                'status': 'ok',
                'service': 'demand-tracking-backend',
                'version': '1.0.0'
            }
        }), 200

    @app.errorhandler(404)
    def not_found(error):
        return jsonify({
            'code': 404,
            'message': '接口不存在',
            'data': None
        }), 404

    @app.errorhandler(405)
    def method_not_allowed(error):
        return jsonify({
            'code': 405,
            'message': '请求方法不允许',
            'data': None
        }), 405

    @app.errorhandler(500)
    def internal_error(error):
        return jsonify({
            'code': 500,
            'message': f'服务器内部错误: {str(error)}',
            'data': None
        }), 500

    with app.app_context():
        db.create_all()

    return app


if __name__ == '__main__':
    app = create_app()
    port = int(os.getenv('PORT', 8005))
    print(f"\n需求跟踪系统后端启动中...")
    print(f"服务地址: http://0.0.0.0:{port}")
    print(f"健康检查: http://0.0.0.0:{port}/api/health")
    print(f"CORS 允许: http://localhost:3005")
    print("=" * 50 + "\n")
    app.run(host='0.0.0.0', port=port, debug=False, use_reloader=False, threaded=True)
