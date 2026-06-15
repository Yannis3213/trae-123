import os

basedir = os.path.abspath(os.path.dirname(__file__))


class Config:
    SECRET_KEY = 'merchant-filing-secret-key-2024'
    SQLALCHEMY_DATABASE_URI = 'sqlite:///' + os.path.join(basedir, 'merchant_filing.db')
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    BACKEND_PORT = 8008
    FRONTEND_PORT = 3008
    CORS_ORIGINS = [
        'http://localhost:3008',
        'http://127.0.0.1:3008'
    ]
