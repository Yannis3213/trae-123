from flask import Flask, jsonify
from flask_cors import CORS
from config import Config
from models import db


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    CORS(app, origins=Config.CORS_ORIGINS, supports_credentials=True)

    db.init_app(app)

    from routes.auth import auth_bp
    from routes.orders import orders_bp
    from routes.stats import stats_bp

    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(orders_bp, url_prefix='/api/orders')
    app.register_blueprint(stats_bp, url_prefix='/api/stats')

    @app.route('/api/health')
    def health():
        return jsonify({
            'status': 'ok',
            'service': '酒店集团-月底集中处理会议订单系统',
            'backend_port': Config.BACKEND_PORT,
            'frontend_port': Config.FRONTEND_PORT
        })

    @app.errorhandler(404)
    def not_found(e):
        return jsonify({'error': 'Not Found', 'message': str(e)}), 404

    @app.errorhandler(500)
    def server_error(e):
        return jsonify({'error': 'Internal Server Error', 'message': str(e)}), 500

    with app.app_context():
        db.create_all()

    return app


if __name__ == '__main__':
    app = create_app()
    app.run(host='0.0.0.0', port=Config.BACKEND_PORT, debug=True)
