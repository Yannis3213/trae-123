from flask import Flask
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from config import Config

db = SQLAlchemy()


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    CORS(app, resources={r"/api/*": {"origins": Config.CORS_ORIGINS}}, supports_credentials=True)

    db.init_app(app)

    from models import init_models
    init_models()

    from blueprints.auth import auth_bp
    from blueprints.filing import filing_bp
    from blueprints.batch import batch_bp
    from blueprints.audit import audit_bp

    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(filing_bp, url_prefix='/api/filing')
    app.register_blueprint(batch_bp, url_prefix='/api/batch')
    app.register_blueprint(audit_bp, url_prefix='/api/audit')

    @app.route('/api/health')
    def health_check():
        return {'status': 'ok', 'port': Config.BACKEND_PORT}, 200

    with app.app_context():
        db.create_all()
        from services.init_service import init_seed_data
        init_seed_data()

    return app


if __name__ == '__main__':
    app = create_app()
    app.run(host='0.0.0.0', port=Config.BACKEND_PORT, debug=True)
