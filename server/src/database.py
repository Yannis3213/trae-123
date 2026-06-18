import sqlite3
import os
from config import Config

def get_db():
    if not os.path.exists(Config.DATA_DIR):
        os.makedirs(Config.DATA_DIR, exist_ok=True)
    conn = sqlite3.connect(Config.DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA foreign_keys = ON')
    return conn

def init_db():
    if not os.path.exists(Config.DATA_DIR):
        os.makedirs(Config.DATA_DIR, exist_ok=True)
    if not os.path.exists(Config.UPLOAD_DIR):
        os.makedirs(Config.UPLOAD_DIR, exist_ok=True)
    conn = get_db()
    cursor = conn.cursor()
    cursor.executescript('''
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('planner', 'director', 'manager')),
        department TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS inspection_orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_no TEXT UNIQUE NOT NULL,
        business_line TEXT NOT NULL CHECK (business_line IN ('inspection', 'defect', 'registration')),
        material_name TEXT NOT NULL,
        material_code TEXT,
        supplier TEXT,
        quantity INTEGER DEFAULT 0,
        unit TEXT DEFAULT '件',
        plan_date DATE,
        deadline DATE,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'synced', 'returned')),
        inspection_result TEXT CHECK (inspection_result IN ('qualified', 'unqualified', 'partial')),
        defect_judgment TEXT CHECK (defect_judgment IN ('confirmed', 'excluded', 'pending')),
        lack_material INTEGER DEFAULT 0,
        abnormal_reason TEXT,
        evidence TEXT,
        created_by INTEGER,
        current_handler INTEGER,
        previous_handler_id INTEGER,
        previous_comment TEXT,
        audit_remark TEXT,
        is_overdue INTEGER DEFAULT 0,
        is_concurrent_conflict INTEGER DEFAULT 0,
        conflict_version INTEGER DEFAULT 1,
        batch_no TEXT,
        production_order TEXT,
        remark TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (created_by) REFERENCES users(id),
        FOREIGN KEY (current_handler) REFERENCES users(id),
        FOREIGN KEY (previous_handler_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_trails (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        action_type TEXT NOT NULL,
        old_status TEXT,
        new_status TEXT,
        action_user_id INTEGER,
        action_user_name TEXT,
        action_user_role TEXT,
        comment TEXT,
        abnormal_reason TEXT,
        correction_detail TEXT,
        ip_address TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (order_id) REFERENCES inspection_orders(id) ON DELETE CASCADE,
        FOREIGN KEY (action_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        file_name TEXT NOT NULL,
        file_path TEXT NOT NULL,
        file_size INTEGER DEFAULT 0,
        file_type TEXT,
        upload_user_id INTEGER,
        upload_user_name TEXT,
        stage TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (order_id) REFERENCES inspection_orders(id) ON DELETE CASCADE,
        FOREIGN KEY (upload_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS batch_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        batch_no TEXT UNIQUE NOT NULL,
        order_count INTEGER DEFAULT 0,
        success_count INTEGER DEFAULT 0,
        fail_count INTEGER DEFAULT 0,
        success_details TEXT,
        fail_details TEXT,
        operator_id INTEGER,
        operator_name TEXT,
        rule_type TEXT,
        audit_summary TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_orders_status ON inspection_orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_business ON inspection_orders(business_line);
    CREATE INDEX IF NOT EXISTS idx_orders_deadline ON inspection_orders(deadline);
    CREATE INDEX IF NOT EXISTS idx_orders_overdue ON inspection_orders(is_overdue);
    CREATE INDEX IF NOT EXISTS idx_audits_order ON audit_trails(order_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_order ON attachments(order_id);
    ''')
    conn.commit()
    conn.close()

if __name__ == '__main__':
    init_db()
    print('数据库初始化完成')
