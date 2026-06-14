import os
from datetime import timedelta

BASE_DIR = os.path.abspath(os.path.dirname(os.path.dirname(__file__)))

class Config:
    SECRET_KEY = os.environ.get('SECRET_KEY', 'dev-secret-key-change-in-production')
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        'DATABASE_URL',
        f'sqlite:///{os.path.join(BASE_DIR, "data", "pv_operation.db")}'
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    UPLOAD_FOLDER = os.path.join(BASE_DIR, 'uploads')
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024
    ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'pdf', 'xlsx', 'xls', 'csv', 'doc', 'docx'}
    BACKEND_PORT = int(os.environ.get('BACKEND_PORT', 8010))
    FRONTEND_PORT = int(os.environ.get('FRONTEND_PORT', 3010))
    CORS_ORIGINS = [
        f'http://localhost:{FRONTEND_PORT}',
        f'http://127.0.0.1:{FRONTEND_PORT}',
    ]
    WARNING_DAYS = 3
    OVERDUE_DAYS = 0
    PROCESS_TIMEOUT_HOURS = 24
