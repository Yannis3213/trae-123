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

        CREATE TABLE IF NOT EXISTS supplement_details (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_id INTEGER NOT NULL,
            audit_id INTEGER,
            field_name TEXT NOT NULL,
            field_label TEXT NOT NULL,
            old_value TEXT,
            new_value TEXT NOT NULL,
            operator TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (ticket_id) REFERENCES complaint_tickets(id),
            FOREIGN KEY (audit_id) REFERENCES audit_trails(id)
        );

        CREATE TABLE IF NOT EXISTS warning_states (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_id INTEGER NOT NULL,
            warning_type TEXT NOT NULL,
            warning_level TEXT NOT NULL,
            warning_message TEXT NOT NULL,
            is_overdue INTEGER NOT NULL DEFAULT 0,
            days_overdue INTEGER DEFAULT 0,
            triggered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            resolved_at TIMESTAMP,
            FOREIGN KEY (ticket_id) REFERENCES complaint_tickets(id)
        );

        CREATE INDEX IF NOT EXISTS idx_tickets_status ON complaint_tickets(status);
        CREATE INDEX IF NOT EXISTS idx_tickets_deadline ON complaint_tickets(deadline);
        CREATE INDEX IF NOT EXISTS idx_audit_ticket ON audit_trails(ticket_id);
        CREATE INDEX IF NOT EXISTS idx_batch_batch_id ON batch_operations(batch_id);
        CREATE INDEX IF NOT EXISTS idx_supplement_ticket ON supplement_details(ticket_id);
        CREATE INDEX IF NOT EXISTS idx_warning_ticket ON warning_states(ticket_id);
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
                    'ticket_no': 'TS202606001',
                    'passenger_name': '刘明',
                    'passenger_phone': '13800138001',
                    'bus_line': '1路',
                    'complaint_type': 'service',
                    'complaint_content': '司机到站不停车，乘客招手也不停靠',
                    'status': 'pending_submit',
                    'created_by': 'registrar',
                    'responsible_person': '线路主管-赵刚',
                    'deadline': '2026-06-10',
                    'warning_level': 'high',
                },
                {
                    'ticket_no': 'TS202606002',
                    'passenger_name': '陈红',
                    'passenger_phone': '13800138002',
                    'bus_line': '12路',
                    'complaint_type': 'safety',
                    'complaint_content': '公交车急刹车导致乘客摔倒',
                    'status': 'pending_submit',
                    'created_by': 'registrar',
                    'responsible_person': '运营中心-孙明',
                    'deadline': '2026-06-12',
                    'warning_level': 'urgent',
                },
                {
                    'ticket_no': 'TS202606003',
                    'passenger_name': '杨帆',
                    'passenger_phone': '13800138003',
                    'bus_line': '5路',
                    'complaint_type': 'attitude',
                    'complaint_content': '售票员服务态度差，说话不礼貌',
                    'status': 'returned',
                    'created_by': 'registrar',
                    'responsible_person': '线路主管-李娜',
                    'deadline': '2026-06-15',
                    'warning_level': 'normal',
                    'is_returned': 1,
                    'return_reason': '责任认定不明确，需补充具体责任人',
                },
                {
                    'ticket_no': 'TS202606004',
                    'passenger_name': '赵刚',
                    'passenger_phone': '13800138004',
                    'bus_line': '8路',
                    'complaint_type': 'service',
                    'complaint_content': '车辆晚点严重，等了40分钟才来车',
                    'status': 'resubmitted',
                    'created_by': 'registrar',
                    'responsible_person': '调度员-周伟',
                    'deadline': '2026-06-08',
                    'warning_level': 'urgent',
                    'resubmit_count': 1,
                    'is_returned': 1,
                    'return_reason': '第一次提交信息不全，重新提交',
                },
                {
                    'ticket_no': 'TS202606005',
                    'passenger_name': '钱伟',
                    'passenger_phone': '13800138005',
                    'bus_line': '15路',
                    'complaint_type': 'safety',
                    'complaint_content': '公交车与其他车辆发生剐蹭',
                    'status': 'processing',
                    'created_by': 'registrar',
                    'responsible_person': '运营中心-吴强',
                    'deadline': '2026-06-05',
                    'warning_level': 'urgent',
                    'responsibility_determination': '司机全责，因操作不当导致事故',
                    'responsibility_person': '司机-马师傅',
                    'reply_content': '已对司机进行批评教育，向乘客致歉并赔偿医药费',
                },
                {
                    'ticket_no': 'TS202606006',
                    'passenger_name': '孙丽',
                    'passenger_phone': '13800138006',
                    'bus_line': '22路',
                    'complaint_type': 'clean',
                    'complaint_content': '车内卫生差，有异味',
                    'status': 'archived',
                    'created_by': 'registrar',
                    'responsible_person': '线路主管-郑芳',
                    'deadline': '2026-06-15',
                    'warning_level': 'normal',
                    'responsibility_determination': '保洁人员责任，清洁不彻底',
                    'responsibility_person': '保洁员-刘阿姨',
                    'reply_content': '已加强清洁频次，每日增加一次消毒',
                    'archive_remark': '处理到位，归档保存',
                },
                {
                    'ticket_no': 'TS202606007',
                    'passenger_name': '周杰',
                    'passenger_phone': '13800138007',
                    'bus_line': '3路',
                    'complaint_type': 'service',
                    'complaint_content': '空调不制冷，夏天乘车闷热',
                    'status': 'pending_audit',
                    'created_by': 'registrar',
                    'responsible_person': '线路主管-钱进',
                    'deadline': '2026-06-18',
                    'warning_level': 'high',
                    'responsibility_determination': '车辆维护部门责任',
                },
                {
                    'ticket_no': 'TS202606008',
                    'passenger_name': '吴明',
                    'passenger_phone': '13800138008',
                    'bus_line': '28路',
                    'complaint_type': 'safety',
                    'complaint_content': '公交车车门夹伤乘客手指',
                    'status': 'pending_archive',
                    'created_by': 'registrar',
                    'responsible_person': '运营中心-郑强',
                    'deadline': '2026-06-14',
                    'warning_level': 'urgent',
                    'responsibility_determination': '司机未尽到观察义务，负全部责任',
                    'responsibility_person': '司机-黄师傅',
                    'reply_content': '已向乘客道歉并支付医疗费用，对司机进行安全教育',
                },
                {
                    'ticket_no': 'TS202606009',
                    'passenger_name': '郑华',
                    'passenger_phone': '13800138009',
                    'bus_line': '16路',
                    'complaint_type': 'service',
                    'complaint_content': '公交司机与乘客发生口角争执',
                    'status': 'returned',
                    'created_by': 'registrar',
                    'responsible_person': '线路主管-王芳',
                    'deadline': '2026-06-03',
                    'warning_level': 'high',
                    'is_returned': 1,
                    'return_reason': '回复内容不完整，需补充具体处理措施',
                    'responsibility_determination': '司机服务态度问题',
                    'responsibility_person': '司机-刘师傅',
                },
                {
                    'ticket_no': 'TS202606010',
                    'passenger_name': '冯强',
                    'passenger_phone': '13800138010',
                    'bus_line': '9路',
                    'complaint_type': 'other',
                    'complaint_content': '公交站台座椅损坏无人维修',
                    'status': 'pending_archive',
                    'created_by': 'registrar',
                    'responsible_person': '设施维护-陈工',
                    'deadline': '2026-06-16',
                    'warning_level': 'normal',
                    'responsibility_determination': '设施维护部门责任',
                    'responsibility_person': '维护员-陈工',
                    'reply_content': '已安排维修人员更换新座椅',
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
                (8, 'create', 'registrar', '投诉登记员', None, 'pending_submit', '创建投诉工单'),
                (8, 'submit', 'registrar', '投诉登记员', 'pending_submit', 'pending_audit', '提交审核'),
                (8, 'audit_pass', 'auditor', '投诉审核主管', 'pending_audit', 'processing', '审核通过，进入办理'),
                (8, 'archive_submit', 'auditor', '投诉审核主管', 'processing', 'pending_archive', '提交归档'),
                (9, 'create', 'registrar', '投诉登记员', None, 'pending_submit', '创建投诉工单'),
                (9, 'submit', 'registrar', '投诉登记员', 'pending_submit', 'pending_audit', '提交审核'),
                (9, 'audit_pass', 'auditor', '投诉审核主管', 'pending_audit', 'processing', '审核通过，进入办理'),
                (9, 'return', 'auditor', '投诉审核主管', 'processing', 'returned', '退回补正：回复内容不完整'),
                (10, 'create', 'registrar', '投诉登记员', None, 'pending_submit', '创建投诉工单'),
                (10, 'submit', 'registrar', '投诉登记员', 'pending_submit', 'pending_audit', '提交审核'),
                (10, 'audit_pass', 'auditor', '投诉审核主管', 'pending_audit', 'processing', '审核通过，进入办理'),
                (10, 'archive_submit', 'auditor', '投诉审核主管', 'processing', 'pending_archive', '提交归档'),
            ]
            cursor.executemany(
                """INSERT INTO audit_trails 
                (ticket_id, action, operator, operator_role, old_status, new_status, remark)
                VALUES (?, ?, ?, ?, ?, ?, ?)""",
                audits
            )

        cursor.execute("SELECT COUNT(*) as cnt FROM supplement_details")
        if cursor.fetchone()['cnt'] == 0:
            supplements = [
                (4, 8, 'responsibility_determination', '责任认定', '', '调度员安排车辆不力，应加强排班管理', 'registrar', '投诉登记员'),
                (4, 8, 'responsibility_person', '责任人', '', '调度员-周伟', 'registrar', '投诉登记员'),
                (5, 11, 'reply_content', '回复内容', '', '已对司机进行批评教育，向乘客致歉并赔偿医药费', 'auditor', '投诉审核主管'),
                (8, 22, 'responsibility_determination', '责任认定', '', '司机未尽到观察义务，负全部责任', 'auditor', '投诉审核主管'),
                (8, 22, 'responsibility_person', '责任人', '', '司机-黄师傅', 'auditor', '投诉审核主管'),
                (9, 26, 'responsibility_determination', '责任认定', '', '司机服务态度问题', 'auditor', '投诉审核主管'),
                (9, 26, 'responsibility_person', '责任人', '', '司机-刘师傅', 'auditor', '投诉审核主管'),
                (10, 30, 'reply_content', '回复内容', '', '已安排维修人员更换新座椅', 'auditor', '投诉审核主管'),
            ]
            cursor.executemany(
                """INSERT INTO supplement_details 
                (ticket_id, audit_id, field_name, field_label, old_value, new_value, operator, operator_role)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                supplements
            )

        cursor.execute("SELECT COUNT(*) as cnt FROM warning_states")
        if cursor.fetchone()['cnt'] == 0:
            from datetime import datetime
            today = datetime(2026, 6, 19)
            warnings = []
            overdue_tickets = [
                (1, '2026-06-10', 'deadline', 'urgent', '处理截止日期已逾期 9 天，请尽快处理'),
                (2, '2026-06-12', 'deadline', 'urgent', '处理截止日期已逾期 7 天，请尽快处理'),
                (4, '2026-06-08', 'deadline', 'urgent', '处理截止日期已逾期 11 天，请尽快处理'),
                (5, '2026-06-05', 'deadline', 'urgent', '处理截止日期已逾期 14 天，请尽快处理'),
                (9, '2026-06-03', 'deadline', 'urgent', '处理截止日期已逾期 16 天，请尽快处理'),
            ]
            for tid, deadline, wtype, wlevel, wmsg in overdue_tickets:
                d = datetime.strptime(deadline, '%Y-%m-%d')
                days_overdue = (today - d).days
                warnings.append((
                    tid, wtype, wlevel, wmsg, 1, days_overdue
                ))
            soon_tickets = [
                (3, '2026-06-15', 'deadline', 'high', '处理截止日期已逾期 4 天，请注意'),
                (7, '2026-06-18', 'deadline', 'high', '处理截止日期已逾期 1 天，请注意'),
                (8, '2026-06-14', 'deadline', 'urgent', '处理截止日期已逾期 5 天，请尽快处理'),
                (10, '2026-06-16', 'deadline', 'normal', '处理截止日期已逾期 3 天，请注意'),
            ]
            for tid, deadline, wtype, wlevel, wmsg in soon_tickets:
                d = datetime.strptime(deadline, '%Y-%m-%d')
                days_overdue = (today - d).days
                warnings.append((
                    tid, wtype, wlevel, wmsg, 1 if days_overdue > 0 else 0, max(days_overdue, 0)
                ))
            cursor.executemany(
                """INSERT INTO warning_states 
                (ticket_id, warning_type, warning_level, warning_message, is_overdue, days_overdue)
                VALUES (?, ?, ?, ?, ?, ?)""",
                warnings
            )
