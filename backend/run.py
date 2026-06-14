import os
from app import create_app, db
from app.config import Config

app = create_app()

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
        print('Database tables created.')
    print(f'Starting backend server on port {Config.BACKEND_PORT}...')
    app.run(host='0.0.0.0', port=Config.BACKEND_PORT, debug=True)
