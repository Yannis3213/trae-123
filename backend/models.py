import sqlite3
import os
from datetime import datetime

DATABASE_FILE = os.path.join(os.path.dirname(__file__), 'legal_bills.db')

ROLE_MAPPING = {
    'registrant': '法律服务账登记员',
    'supervisor': '法律服务账审核主管',
    'reviewer': '法务服务中心复核负责人',
    'case_assistant': '案件助理',
    'lawyer': '承办律师',
    'director': '律所主任'
}

STATUS_MAPPING = {
    'pending': '待接单',
    'accepted': '已接单',
    'verified': '验收通过'
}

STAGE_MAPPING = {
    'registration': '登记阶段',
    'verification': '核验阶段',
    'review': '复核阶段'
}


def get_db():
    conn = sqlite3.connect(DATABASE_FILE)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL,
            full_name TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS legal_bills (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            bill_no TEXT UNIQUE NOT NULL,
            batch_no TEXT,
            source TEXT,
            client_name TEXT,
            case_no TEXT,
            lawyer_name TEXT,
            amount REAL,
            bill_date TEXT,
            due_date TEXT,
            status TEXT DEFAULT 'pending',
            registrant_id INTEGER,
            supervisor_id INTEGER,
            reviewer_id INTEGER,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (registrant_id) REFERENCES users (id),
            FOREIGN KEY (supervisor_id) REFERENCES users (id),
            FOREIGN KEY (reviewer_id) REFERENCES users (id)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS bill_evidence (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            bill_id INTEGER NOT NULL,
            type TEXT,
            description TEXT,
            file_name TEXT,
            stage TEXT,
            uploader_id INTEGER,
            handler_name TEXT,
            difference TEXT,
            audit_remark TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (bill_id) REFERENCES legal_bills (id),
            FOREIGN KEY (uploader_id) REFERENCES users (id)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS bill_exceptions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            bill_id INTEGER NOT NULL,
            field TEXT,
            original_value TEXT,
            corrected_value TEXT,
            reason TEXT,
            stage TEXT,
            handler_id INTEGER,
            handler_name TEXT,
            difference TEXT,
            audit_remark TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (bill_id) REFERENCES legal_bills (id),
            FOREIGN KEY (handler_id) REFERENCES users (id)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS bill_audits (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            bill_id INTEGER NOT NULL,
            operator_id INTEGER,
            operator_role TEXT,
            action TEXT,
            old_status TEXT,
            new_status TEXT,
            remark TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (bill_id) REFERENCES legal_bills (id),
            FOREIGN KEY (operator_id) REFERENCES users (id)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS bill_offline_ledger (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            bill_id INTEGER,
            batch_no TEXT,
            source TEXT,
            original_content TEXT,
            difference TEXT,
            duplicate_flag INTEGER DEFAULT 0,
            import_time TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (bill_id) REFERENCES legal_bills (id)
        )
    ''')

    conn.commit()
    conn.close()


def row_to_dict(row):
    if row is None:
        return None
    return dict(row)


def rows_to_list(rows):
    return [row_to_dict(row) for row in rows]
