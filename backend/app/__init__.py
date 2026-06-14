import os
from datetime import datetime
from flask import Flask, jsonify
from flask_sqlalchemy import SQLAlchemy
from flask_cors import CORS

db = SQLAlchemy()


def create_app(config_class):
    app = Flask(__name__)
    app.config.from_object(config_class)

    os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
    os.makedirs(os.path.dirname(app.config['SQLALCHEMY_DATABASE_URI'].replace('sqlite:///', '')), exist_ok=True)

    CORS(app, resources={r"/api/*": {"origins": app.config['CORS_ORIGIN']}}, supports_credentials=True)

    db.init_app(app)

    from app.routes.auth import auth_bp
    from app.routes.records import records_bp
    from app.routes.attachments import attachments_bp
    from app.routes.audit import audit_bp
    from app.routes.batch_import import batch_import_bp
    from app.routes.batch_update import batch_update_bp
    from app.routes.stats import stats_bp

    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(records_bp, url_prefix='/api')
    app.register_blueprint(attachments_bp, url_prefix='/api/attachments')
    app.register_blueprint(audit_bp, url_prefix='/api')
    app.register_blueprint(batch_import_bp, url_prefix='/api/batch')
    app.register_blueprint(batch_update_bp, url_prefix='/api/batch')
    app.register_blueprint(stats_bp, url_prefix='/api/stats')

    with app.app_context():
        from app import models
        db.create_all()

    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"success": False, "code": "404", "error": "接口不存在"}), 404

    @app.errorhandler(500)
    def server_error(e):
        return jsonify({"success": False, "code": "500", "error": "服务器内部错误"}), 500

    @app.before_request
    def check_overdue():
        from app.models import ImmuneRecord
        try:
            now = datetime.now().date()
            overdue_records = ImmuneRecord.query.filter(
                ImmuneRecord.deadline.isnot(None),
                ImmuneRecord.deadline < now,
                ImmuneRecord.overdue_flag == 0,
                ImmuneRecord.status.in_(['pending_submit', 'pending_verify'])
            ).all()
            for r in overdue_records:
                r.overdue_flag = 1
            db.session.commit()
        except Exception:
            db.session.rollback()

    return app
