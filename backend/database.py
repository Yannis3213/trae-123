import sqlite3
import os
from contextlib import contextmanager

DB_PATH = os.path.join(os.path.dirname(__file__), 'data', 'complaint_system.db')

def init_db_dir():
    db_dir = os.path.dirname(DB_PATH)
    if not os.path.exists(db_dir):
        os.makedirs(db_dir)

@contextmanager
def get_db():
    init_db_dir()
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def init_schema():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL,
            name TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS complaint_tickets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_no TEXT UNIQUE NOT NULL,
            passenger_name TEXT NOT NULL,
            passenger_phone TEXT NOT NULL,
            bus_line TEXT NOT NULL,
            complaint_type TEXT NOT NULL,
            complaint_content TEXT NOT NULL,
            complaint_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            status TEXT NOT NULL DEFAULT 'pending_submit',
            responsible_person TEXT,
            deadline TEXT,
            warning_level TEXT DEFAULT 'normal',
            responsibility_determination TEXT,
            responsibility_person TEXT,
            reply_content TEXT,
            reply_time TIMESTAMP,
            archive_remark TEXT,
            archive_time TIMESTAMP,
            created_by TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            resubmit_count INTEGER DEFAULT 0,
            is_returned INTEGER DEFAULT 0,
            return_reason TEXT
        );

        CREATE TABLE IF NOT EXISTS audit_trails (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_id INTEGER NOT NULL,
            action TEXT NOT NULL,
            operator TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            old_status TEXT,
            new_status TEXT,
            remark TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (ticket_id) REFERENCES complaint_tickets(id)
        );

        CREATE TABLE IF NOT EXISTS batch_operations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            batch_id TEXT NOT NULL,
            operation_type TEXT NOT NULL,
            ticket_id INTEGER NOT NULL,
            ticket_no TEXT NOT NULL,
            old_status TEXT,
            new_status TEXT,
            success INTEGER NOT NULL DEFAULT 1,
            fail_reason TEXT,
            operator TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (ticket_id) REFERENCES complaint_tickets(id)
        );

        CREATE INDEX IF NOT EXISTS idx_tickets_status ON complaint_tickets(status);
        CREATE INDEX IF NOT EXISTS idx_tickets_deadline ON complaint_tickets(deadline);
        CREATE INDEX IF NOT EXISTS idx_audit_ticket ON audit_trails(ticket_id);
        CREATE INDEX IF NOT EXISTS idx_batch_batch_id ON batch_operations(batch_id);
        """)

def seed_data():
    with get_db() as conn:
        cursor = conn.cursor()
        
        cursor.execute("SELECT COUNT(*) as cnt FROM users")
        if cursor.fetchone()['cnt'] == 0:
            users = [
                ('registrar', '123456', 'registrar', '投诉登记员-小李'),
                ('auditor', '123456', 'auditor', '投诉审核主管-王主管'),
                ('reviewer', '123456', 'reviewer', '城市公交公司复核负责人-张总'),
            ]
            cursor.executemany(
                "INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)",
                users
            )

        cursor.execute("SELECT COUNT(*) as cnt FROM complaint_tickets")
        if cursor.fetchone()['cnt'] == 0:
            tickets = [
                {
                    'ticket_no': 'TS202506001',
                    'passenger_name': '刘明',
                    'passenger_phone': '13800138001',
                    'bus_line': '1路',
                    'complaint_type': 'service',
                    'complaint_content': '司机到站不停车，乘客招手也不停靠',
                    'status': 'pending_submit',
                    'created_by': 'registrar',
                    'responsible_person': '线路主管-赵刚',
                    'deadline': '2025-06-25',
                    'warning_level': 'normal',
                },
                {
                    'ticket_no': 'TS202506002',
                    'passenger_name': '陈红',
                    'passenger_phone': '13800138002',
                    'bus_line': '12路',
                    'complaint_type': 'safety',
                    'complaint_content': '公交车急刹车导致乘客摔倒',
                    'status': 'pending_submit',
                    'created_by': 'registrar',
                    'responsible_person': '运营中心-孙明',
                    'deadline': '2025-06-23',
                    'warning_level': 'high',
                },
                {
                    'ticket_no': 'TS202506003',
                    'passenger_name': '杨帆',
                    'passenger_phone': '13800138003',
                    'bus_line': '5路',
                    'complaint_type': 'attitude',
                    'complaint_content': '售票员服务态度差，说话不礼貌',
                    'status': 'returned',
                    'created_by': 'registrar',
                    'responsible_person': '线路主管-李娜',
                    'deadline': '2025-06-28',
                    'warning_level': 'normal',
                    'is_returned': 1,
                    'return_reason': '责任认定不明确，需补充具体责任人',
                },
                {
                    'ticket_no': 'TS202506004',
                    'passenger_name': '赵刚',
                    'passenger_phone': '13800138004',
                    'bus_line': '8路',
                    'complaint_type': 'service',
                    'complaint_content': '车辆晚点严重，等了40分钟才来车',
                    'status': 'resubmitted',
                    'created_by': 'registrar',
                    'responsible_person': '调度员-周伟',
                    'deadline': '2025-06-20',
                    'warning_level': 'high',
                    'resubmit_count': 1,
                    'is_returned': 1,
                    'return_reason': '第一次提交信息不全，重新提交',
                },
                {
                    'ticket_no': 'TS202506005',
                    'passenger_name': '钱伟',
                    'passenger_phone': '13800138005',
                    'bus_line': '15路',
                    'complaint_type': 'safety',
                    'complaint_content': '公交车与其他车辆发生剐蹭',
                    'status': 'processing',
                    'created_by': 'registrar',
                    'responsible_person': '运营中心-吴强',
                    'deadline': '2025-06-30',
                    'warning_level': 'urgent',
                    'responsibility_determination': '司机全责，因操作不当导致事故',
                    'responsibility_person': '司机-马师傅',
                    'reply_content': '已对司机进行批评教育，向乘客致歉并赔偿医药费',
                },
                {
                    'ticket_no': 'TS202506006',
                    'passenger_name': '孙丽',
                    'passenger_phone': '13800138006',
                    'bus_line': '22路',
                    'complaint_type': 'clean',
                    'complaint_content': '车内卫生差，有异味',
                    'status': 'archived',
                    'created_by': 'registrar',
                    'responsible_person': '线路主管-郑芳',
                    'deadline': '2025-06-15',
                    'warning_level': 'normal',
                    'responsibility_determination': '保洁人员责任，清洁不彻底',
                    'responsibility_person': '保洁员-刘阿姨',
                    'reply_content': '已加强清洁频次，每日增加一次消毒',
                    'archive_remark': '处理到位，归档保存',
                },
                {
                    'ticket_no': 'TS202506007',
                    'passenger_name': '周杰',
                    'passenger_phone': '13800138007',
                    'bus_line': '3路',
                    'complaint_type': 'service',
                    'complaint_content': '空调不制冷，夏天乘车闷热',
                    'status': 'pending_audit',
                    'created_by': 'registrar',
                    'responsible_person': '线路主管-钱进',
                    'deadline': '2025-06-22',
                    'warning_level': 'normal',
                    'responsibility_determination': '车辆维护部门责任',
                },
            ]
            for t in tickets:
                columns = ', '.join(t.keys())
                placeholders = ', '.join(['?'] * len(t))
                values = list(t.values())
                cursor.execute(
                    f"INSERT INTO complaint_tickets ({columns}) VALUES ({placeholders})",
                    values
                )

        cursor.execute("SELECT COUNT(*) as cnt FROM audit_trails")
        if cursor.fetchone()['cnt'] == 0:
            audits = [
                (1, 'create', 'registrar', '投诉登记员', None, 'pending_submit', '创建投诉工单'),
                (2, 'create', 'registrar', '投诉登记员', None, 'pending_submit', '创建投诉工单'),
                (3, 'create', 'registrar', '投诉登记员', None, 'pending_submit', '创建投诉工单'),
                (3, 'submit', 'registrar', '投诉登记员', 'pending_submit', 'pending_audit', '提交审核'),
                (3, 'return', 'auditor', '投诉审核主管', 'pending_audit', 'returned', '退回补正：责任认定不明确'),
                (4, 'create', 'registrar', '投诉登记员', None, 'pending_submit', '创建投诉工单'),
                (4, 'submit', 'registrar', '投诉登记员', 'pending_submit', 'pending_audit', '提交审核'),
                (4, 'return', 'auditor', '投诉审核主管', 'pending_audit', 'returned', '退回补正：信息不全'),
                (4, 'resubmit', 'registrar', '投诉登记员', 'returned', 'resubmitted', '重新提交'),
                (5, 'create', 'registrar', '投诉登记员', None, 'pending_submit', '创建投诉工单'),
                (5, 'submit', 'registrar', '投诉登记员', 'pending_submit', 'pending_audit', '提交审核'),
                (5, 'audit_pass', 'auditor', '投诉审核主管', 'pending_audit', 'processing', '审核通过，进入办理'),
                (6, 'create', 'registrar', '投诉登记员', None, 'pending_submit', '创建投诉工单'),
                (6, 'submit', 'registrar', '投诉登记员', 'pending_submit', 'pending_audit', '提交审核'),
                (6, 'audit_pass', 'auditor', '投诉审核主管', 'pending_audit', 'processing', '审核通过，进入办理'),
                (6, 'archive_submit', 'auditor', '投诉审核主管', 'processing', 'pending_archive', '提交归档'),
                (6, 'archive', 'reviewer', '城市公交公司复核负责人', 'pending_archive', 'archived', '归档完成'),
                (7, 'create', 'registrar', '投诉登记员', None, 'pending_submit', '创建投诉工单'),
                (7, 'submit', 'registrar', '投诉登记员', 'pending_submit', 'pending_audit', '提交审核'),
            ]
            cursor.executemany(
                """INSERT INTO audit_trails 
                (ticket_id, action, operator, operator_role, old_status, new_status, remark)
                VALUES (?, ?, ?, ?, ?, ?, ?)""",
                audits
            )
