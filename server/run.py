import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from flask import Flask, jsonify
from flask_cors import CORS
from config import Config
from src.database import init_db
from src.routes import auth, orders, attachments

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    app.config['MAX_CONTENT_LENGTH'] = Config.MAX_CONTENT_LENGTH

    CORS(app, resources={r"/api/*": {
        "origins": [Config.FRONTEND_ORIGIN],
        "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        "allow_headers": ["Content-Type", "Authorization"],
        "expose_headers": ["Content-Disposition"],
        "supports_credentials": True
    }})

    init_db()

    @app.route('/')
    def index():
        return jsonify({
            'name': '制造工厂-月底集中处理来料检验单系统 API',
            'version': '1.0.0',
            'status': 'running',
            'frontend': Config.FRONTEND_ORIGIN,
            'endpoints': {
                'auth': '/api/auth/*',
                'orders': '/api/orders/*',
                'attachments': '/api/attachments/*'
            }
        })

    app.register_blueprint(auth.bp, url_prefix='/api/auth')
    app.register_blueprint(orders.bp, url_prefix='/api/orders')
    app.register_blueprint(attachments.bp, url_prefix='/api/attachments')

    @app.errorhandler(404)
    def not_found(e):
        return jsonify({'error': '接口不存在', 'code': 404}), 404

    @app.errorhandler(500)
    def server_error(e):
        return jsonify({'error': f'服务器内部错误: {str(e)}', 'code': 500}), 500

    return app

if __name__ == '__main__':
    app = create_app()
    app.run(host='0.0.0.0', port=8004, debug=True, use_reloader=False)
