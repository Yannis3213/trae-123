from flask import Flask
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from config import Config

db = SQLAlchemy()

MIGRATIONS = [
    ('batch_item_results', 'conflict_filing_id', 'INTEGER'),
    ('batch_item_results', 'conflict_filing_no', 'VARCHAR(50)'),
    ('batch_item_results', 'conflict_status', 'VARCHAR(30)'),
    ('batch_item_results', 'is_override', 'BOOLEAN DEFAULT 0'),
]


def run_migrations(app):
    with app.app_context():
        for table, column, col_type in MIGRATIONS:
            try:
                result = db.session.execute(
                    db.text(f"PRAGMA table_info({table})")
                ).fetchall()
                existing_columns = [row[1] for row in result]
                if column not in existing_columns:
                    db.session.execute(
                        db.text(f"ALTER TABLE {table} ADD COLUMN {column} {col_type}")
                    )
                    db.session.commit()
                    app.logger.info(f'Migration: added {table}.{column}')
            except Exception as e:
                db.session.rollback()
                app.logger.warning(f'Migration skipped {table}.{column}: {e}')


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
        run_migrations(app)
        from services.init_service import init_seed_data
        init_seed_data()

    return app


if __name__ == '__main__':
    app = create_app()
    app.run(host='0.0.0.0', port=Config.BACKEND_PORT, debug=True)
