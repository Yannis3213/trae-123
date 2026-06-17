import sqlite3
import os
from datetime import datetime, timedelta
from flask import g

DB_PATH = os.path.join(os.path.dirname(__file__), 'app.db')
SCHEMA_PATH = os.path.join(os.path.dirname(__file__), 'schema.sql')

DEMO_PASSWORD = '123456'

def get_db():
    if 'db' not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
        g.db.execute('PRAGMA foreign_keys = ON')
    return g.db

def close_db(e=None):
    db = g.pop('db', None)
    if db is not None:
        db.close()

def init_db():
    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)
    db = sqlite3.connect(DB_PATH)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys = ON')
    with open(SCHEMA_PATH, 'r', encoding='utf-8') as f:
        db.executescript(f.read())
    db.commit()
    db.close()
    print('Database initialized successfully')

def calculate_warning_level(deadline_str: str) -> str:
    deadline = datetime.fromisoformat(deadline_str.replace('Z', '+00:00'))
    now = datetime.now()
    diff = deadline - now
    if diff < timedelta(0):
        return 'overdue'
    elif diff < timedelta(days=2):
        return 'approaching'
    else:
        return 'normal'

def get_evidence_summary(db, appointment_id: str, evidence_type: str):
    cursor = db.execute(
        'SELECT COUNT(*) as count, MAX(created_at) as last_updated FROM evidences '
        'WHERE appointment_id = ? AND type = ?',
        (appointment_id, evidence_type)
    )
    row = cursor.fetchone()
    return {
        'count': row['count'] or 0,
        'lastUpdated': row['last_updated'] or '',
        'hasRequired': (row['count'] or 0) > 0
    }

def row_to_dict(row):
    if row is None:
        return None
    return {key: row[key] for key in row.keys()}
