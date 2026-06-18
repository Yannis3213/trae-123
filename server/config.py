import os

class Config:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    DATA_DIR = os.path.join(BASE_DIR, 'data')
    UPLOAD_DIR = os.path.join(BASE_DIR, 'uploads')
    DB_PATH = os.path.join(DATA_DIR, 'inspection.db')
    SECRET_KEY = 'zqzl-factory-inspection-secret-key-2024'
    JWT_EXPIRATION_HOURS = 24
    FRONTEND_ORIGIN = 'http://localhost:3004'
    ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'pdf', 'xlsx', 'xls', 'doc', 'docx'}
    MAX_CONTENT_LENGTH = 50 * 1024 * 1024
