import sqlite3
import os
from datetime import datetime, timedelta
from werkzeug.security import generate_password_hash

DB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
DB_PATH = os.path.join(DB_DIR, 'app.db')


def get_conn():
    os.makedirs(DB_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    os.makedirs(DB_DIR, exist_ok=True)
    conn = get_conn()
    c = conn.cursor()

    tables = [
        '''CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            real_name TEXT NOT NULL,
            role TEXT NOT NULL,
            created_at TEXT NOT NULL
        )''',
        '''CREATE TABLE IF NOT EXISTS treatment_cards (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            card_no TEXT UNIQUE NOT NULL,
            customer_name TEXT NOT NULL,
            card_type TEXT NOT NULL,
            total_times INTEGER NOT NULL DEFAULT 0,
            used_times INTEGER NOT NULL DEFAULT 0,
            remaining_times INTEGER NOT NULL DEFAULT 0,
            consultant TEXT DEFAULT '',
            therapist TEXT DEFAULT '',
            store_name TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT '待核验',
            sub_status TEXT NOT NULL DEFAULT '顺利',
            evidence_json TEXT DEFAULT '',
            deadline_at TEXT,
            version INTEGER NOT NULL DEFAULT 1,
            created_by INTEGER,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY(created_by) REFERENCES users(id)
        )''',
        '''CREATE TABLE IF NOT EXISTS card_consumptions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            card_id INTEGER NOT NULL,
            service_date TEXT NOT NULL,
            service_item TEXT NOT NULL,
            therapist TEXT DEFAULT '',
            remark TEXT DEFAULT '',
            created_by INTEGER,
            created_at TEXT NOT NULL,
            FOREIGN KEY(card_id) REFERENCES treatment_cards(id) ON DELETE CASCADE
        )''',
        '''CREATE TABLE IF NOT EXISTS attachments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            business_type TEXT NOT NULL,
            business_id INTEGER NOT NULL,
            file_name TEXT NOT NULL,
            file_url TEXT NOT NULL,
            file_size INTEGER DEFAULT 0,
            created_by INTEGER,
            created_at TEXT NOT NULL
        )''',
        '''CREATE TABLE IF NOT EXISTS processing_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            business_type TEXT NOT NULL DEFAULT 'treatment_card',
            business_id INTEGER NOT NULL,
            action TEXT NOT NULL,
            old_status TEXT DEFAULT '',
            new_status TEXT DEFAULT '',
            operator_id INTEGER,
            operator_name TEXT DEFAULT '',
            remark TEXT DEFAULT '',
            created_at TEXT NOT NULL
        )''',
        '''CREATE TABLE IF NOT EXISTS audit_notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            card_id INTEGER NOT NULL,
            content TEXT NOT NULL,
            operator_id INTEGER,
            operator_name TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY(card_id) REFERENCES treatment_cards(id) ON DELETE CASCADE
        )''',
        '''CREATE TABLE IF NOT EXISTS anomaly_causes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            card_id INTEGER NOT NULL,
            cause_type TEXT NOT NULL,
            description TEXT NOT NULL,
            operator_id INTEGER,
            operator_name TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY(card_id) REFERENCES treatment_cards(id) ON DELETE CASCADE
        )'''
    ]
    for t in tables:
        c.execute(t)

    indexes = [
        "CREATE INDEX IF NOT EXISTS idx_tc_status ON treatment_cards(status)",
        "CREATE INDEX IF NOT EXISTS idx_tc_sub_status ON treatment_cards(sub_status)",
        "CREATE INDEX IF NOT EXISTS idx_cons_card ON card_consumptions(card_id)",
        "CREATE INDEX IF NOT EXISTS idx_attach_biz ON attachments(business_type, business_id)",
        "CREATE INDEX IF NOT EXISTS idx_logs_biz ON processing_logs(business_type, business_id)",
        "CREATE INDEX IF NOT EXISTS idx_notes_card ON audit_notes(card_id)",
        "CREATE INDEX IF NOT EXISTS idx_causes_card ON anomaly_causes(card_id)"
    ]
    for idx in indexes:
        c.execute(idx)

    c.execute("SELECT COUNT(*) FROM users")
    if c.fetchone()[0] == 0:
        _seed_data(conn)

    conn.commit()
    conn.close()


def _seed_data(conn):
    c = conn.cursor()
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    past = (datetime.now() - timedelta(days=60)).strftime('%Y-%m-%d %H:%M:%S')
    future_30 = (datetime.now() + timedelta(days=30)).strftime('%Y-%m-%d %H:%M:%S')
    future_10 = (datetime.now() + timedelta(days=10)).strftime('%Y-%m-%d %H:%M:%S')
    overdue = (datetime.now() - timedelta(days=5)).strftime('%Y-%m-%d %H:%M:%S')

    users = [
        ('registrar', generate_password_hash('123456'), '李小雅', '疗程卡登记员', now),
        ('auditor', generate_password_hash('123456'), '王审核', '疗程卡审核主管', now),
        ('reviewer', generate_password_hash('123456'), '张复核', '美容连锁门店复核负责人', now),
        ('manager', generate_password_hash('123456'), '陈店长', '门店店长', now),
    ]
    c.executemany(
        "INSERT INTO users (username, password_hash, real_name, role, created_at) VALUES (?, ?, ?, ?, ?)",
        users
    )

    cards = [
        ('TC202606001', '刘美丽', '水光针疗程卡', 10, 2, 8, '美容顾问A', '护理师甲', '朝阳旗舰店', '待核验', '顺利',
         '{"signature":"客户已签字确认","photos":3}', future_30, 1, 1, past, past),
        ('TC202606002', '赵优雅', '面部抗衰老疗程卡', 8, 1, 7, '美容顾问B', '护理师乙', '朝阳旗舰店', '待核验', '缺证据',
         '', future_10, 1, 1, past, past),
        ('TC202606003', '孙青春', '肩颈舒缓疗程卡', 12, 5, 7, '美容顾问A', '护理师丙', '海淀分店', '核验完成', '已归档',
         '{"signature":"已签","photos":5}', future_30, 4, 1, past, past),
        ('TC202606004', '钱靓丽', '瘦身塑形疗程卡', 15, 3, 12, '美容顾问C', '护理师丁', '朝阳旗舰店', '核验失败', '退回补正',
         '{"signature":"旧确认单，客户未重新签"}', future_30, 2, 1, past, past),
        ('TC202606005', '周美颜', '深层补水疗程卡', 6, 4, 2, '美容顾问B', '护理师甲', '西城分店', '待核验', '逾期',
         '{"signature":"已签","photos":2}', overdue, 1, 1, past, past),
        ('TC202606006', '吴时尚', '眼部护理疗程卡', 10, 1, 9, '美容顾问A', '护理师乙', '朝阳旗舰店', '待核验', '状态冲突',
         '{"signature":"已签","photos":1}', future_30, 2, 1, past, past),
        ('TC202606007', '郑精致', '光子嫩肤疗程卡', 8, 0, 8, '美容顾问C', '护理师丙', '海淀分店', '核验完成', '已归档',
         '{"signature":"客户签字确认","photos":4}', future_30, 2, 1, past, past),
    ]
    c.executemany(
        """INSERT INTO treatment_cards
        (card_no, customer_name, card_type, total_times, used_times, remaining_times,
         consultant, therapist, store_name, status, sub_status, evidence_json, deadline_at,
         version, created_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        cards
    )

    consumptions = [
        (1, (datetime.now() - timedelta(days=45)).strftime('%Y-%m-%d'), '水光针第1次', '护理师甲', '首次体验', 1, past),
        (1, (datetime.now() - timedelta(days=30)).strftime('%Y-%m-%d'), '水光针第2次', '护理师甲', '效果良好', 1, past),
        (2, (datetime.now() - timedelta(days=20)).strftime('%Y-%m-%d'), '面部抗衰老第1次', '护理师乙', '', 1, past),
        (3, (datetime.now() - timedelta(days=50)).strftime('%Y-%m-%d'), '肩颈舒缓第1次', '护理师丙', '', 1, past),
        (3, (datetime.now() - timedelta(days=40)).strftime('%Y-%m-%d'), '肩颈舒缓第2次', '护理师丙', '', 1, past),
        (3, (datetime.now() - timedelta(days=30)).strftime('%Y-%m-%d'), '肩颈舒缓第3次', '护理师丙', '', 1, past),
        (3, (datetime.now() - timedelta(days=20)).strftime('%Y-%m-%d'), '肩颈舒缓第4次', '护理师丙', '', 1, past),
        (3, (datetime.now() - timedelta(days=10)).strftime('%Y-%m-%d'), '肩颈舒缓第5次', '护理师丙', '', 1, past),
        (4, (datetime.now() - timedelta(days=35)).strftime('%Y-%m-%d'), '瘦身塑形第1次', '护理师丁', '', 1, past),
        (4, (datetime.now() - timedelta(days=25)).strftime('%Y-%m-%d'), '瘦身塑形第2次', '护理师丁', '', 1, past),
        (4, (datetime.now() - timedelta(days=15)).strftime('%Y-%m-%d'), '瘦身塑形第3次', '护理师丁', '', 1, past),
        (5, (datetime.now() - timedelta(days=25)).strftime('%Y-%m-%d'), '深层补水第1次', '护理师甲', '', 1, past),
        (5, (datetime.now() - timedelta(days=20)).strftime('%Y-%m-%d'), '深层补水第2次', '护理师甲', '', 1, past),
        (5, (datetime.now() - timedelta(days=15)).strftime('%Y-%m-%d'), '深层补水第3次', '护理师甲', '', 1, past),
        (5, (datetime.now() - timedelta(days=10)).strftime('%Y-%m-%d'), '深层补水第4次', '护理师甲', '剩余提醒：仅剩2次', 1, past),
        (6, (datetime.now() - timedelta(days=5)).strftime('%Y-%m-%d'), '眼部护理第1次', '护理师乙', '', 1, past),
    ]
    c.executemany(
        """INSERT INTO card_consumptions
        (card_id, service_date, service_item, therapist, remark, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)""",
        consumptions
    )

    attachments = [
        ('treatment_card', 1, '客户签字确认单.jpg', '/static/placeholder1.jpg', 102400, 1, past),
        ('treatment_card', 1, '服务现场照.jpg', '/static/placeholder2.jpg', 204800, 1, past),
        ('treatment_card', 3, '完成确认单.pdf', '/static/placeholder3.pdf', 512000, 2, past),
        ('treatment_card', 4, '旧确认单.jpg', '/static/placeholder4.jpg', 100000, 1, past),
        ('treatment_card', 5, '客户签字.jpg', '/static/placeholder5.jpg', 95000, 1, past),
        ('treatment_card', 7, '新开卡确认单.jpg', '/static/placeholder6.jpg', 120000, 1, past),
    ]
    c.executemany(
        """INSERT INTO attachments
        (business_type, business_id, file_name, file_url, file_size, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)""",
        attachments
    )

    logs = [
        ('treatment_card', 1, '创建疗程卡', '', '待核验', 1, '李小雅', '新建疗程卡', past),
        ('treatment_card', 1, '消耗登记', '待核验', '待核验', 1, '李小雅', '水光针第1次消耗', past),
        ('treatment_card', 1, '消耗登记', '待核验', '待核验', 1, '李小雅', '水光针第2次消耗', past),
        ('treatment_card', 1, '附件上传', '待核验', '待核验', 1, '李小雅', '上传附件：客户签字确认单.jpg', past),
        ('treatment_card', 1, '附件上传', '待核验', '待核验', 1, '李小雅', '上传附件：服务现场照.jpg', past),
        ('treatment_card', 2, '创建疗程卡', '', '待核验', 1, '李小雅', '新建疗程卡，无证据自动标记缺证据', past),
        ('treatment_card', 2, '消耗登记', '待核验', '待核验', 1, '李小雅', '面部抗衰老第1次消耗', past),
        ('treatment_card', 2, '核验拦截', '待核验', '待核验', 2, '王审核', '剩余提醒缺记录时不能悄悄放行：证据为空', past),
        ('treatment_card', 3, '创建疗程卡', '', '待核验', 1, '李小雅', '新建疗程卡', past),
        ('treatment_card', 3, '消耗登记', '待核验', '待核验', 1, '李小雅', '肩颈舒缓第1次消耗', past),
        ('treatment_card', 3, '消耗登记', '待核验', '待核验', 1, '李小雅', '肩颈舒缓第2次消耗', past),
        ('treatment_card', 3, '消耗登记', '待核验', '待核验', 1, '李小雅', '肩颈舒缓第3次消耗', past),
        ('treatment_card', 3, '消耗登记', '待核验', '待核验', 1, '李小雅', '肩颈舒缓第4次消耗', past),
        ('treatment_card', 3, '消耗登记', '待核验', '待核验', 1, '李小雅', '肩颈舒缓第5次消耗', past),
        ('treatment_card', 3, '办理核验', '待核验', '核验完成', 2, '王审核', '核验通过，材料齐全', past),
        ('treatment_card', 3, '附件上传', '核验完成', '核验完成', 2, '王审核', '上传附件：完成确认单.pdf', past),
        ('treatment_card', 3, '复核归档', '核验完成', '核验完成', 3, '张复核', '已复核归档，子状态变更为已归档', past),
        ('treatment_card', 3, '操作拦截-已归档', '核验完成', '核验完成', 1, '李小雅', '已归档记录禁止登记消耗（模拟越权尝试）', past),
        ('treatment_card', 3, '操作拦截-已归档', '核验完成', '核验完成', 1, '李小雅', '已归档记录禁止上传附件（模拟越权尝试）', past),
        ('treatment_card', 3, '操作拦截-已归档', '核验完成', '核验完成', 2, '王审核', '已归档记录禁止办理核验（模拟越权尝试）', past),
        ('treatment_card', 4, '创建疗程卡', '', '待核验', 1, '李小雅', '新建疗程卡', past),
        ('treatment_card', 4, '消耗登记', '待核验', '待核验', 1, '李小雅', '瘦身塑形第1次消耗', past),
        ('treatment_card', 4, '消耗登记', '待核验', '待核验', 1, '李小雅', '瘦身塑形第2次消耗', past),
        ('treatment_card', 4, '消耗登记', '待核验', '待核验', 1, '李小雅', '瘦身塑形第3次消耗', past),
        ('treatment_card', 4, '退回补正', '待核验', '核验失败', 2, '王审核', '附件为旧确认单，需客户重新签字', past),
        ('treatment_card', 4, '附件上传', '核验失败', '核验失败', 1, '李小雅', '上传附件：旧确认单.jpg', past),
        ('treatment_card', 5, '创建疗程卡', '', '待核验', 1, '李小雅', '新建疗程卡', past),
        ('treatment_card', 5, '消耗登记', '待核验', '待核验', 1, '李小雅', '深层补水第1次消耗', past),
        ('treatment_card', 5, '消耗登记', '待核验', '待核验', 1, '李小雅', '深层补水第2次消耗', past),
        ('treatment_card', 5, '消耗登记', '待核验', '待核验', 1, '李小雅', '深层补水第3次消耗', past),
        ('treatment_card', 5, '消耗登记', '待核验', '待核验', 1, '李小雅', '深层补水第4次消耗，剩余≤3次触发提醒', past),
        ('treatment_card', 5, '剩余提醒', '待核验', '待核验', 1, '李小雅', '剩余次数≤3，触发提醒', past),
        ('treatment_card', 5, '核验拦截', '待核验', '待核验', 2, '王审核', '逾期单据不可整批放行', past),
        ('treatment_card', 5, '附件上传', '待核验', '待核验', 1, '李小雅', '上传附件：客户签字.jpg', past),
        ('treatment_card', 6, '创建疗程卡', '', '待核验', 1, '李小雅', '新建疗程卡', past),
        ('treatment_card', 6, '消耗登记', '待核验', '待核验', 1, '李小雅', '眼部护理第1次消耗', past),
        ('treatment_card', 6, '核验拦截', '待核验', '待核验', 2, '王审核', '状态冲突：数据版本不一致，需刷新重试', past),
        ('treatment_card', 7, '创建疗程卡', '', '待核验', 1, '李小雅', '新建疗程卡', past),
        ('treatment_card', 7, '办理核验', '待核验', '核验完成', 2, '王审核', '核验通过', past),
        ('treatment_card', 7, '附件上传', '核验完成', '核验完成', 1, '李小雅', '上传附件：新开卡确认单.jpg', past),
        ('treatment_card', 7, '复核归档', '核验完成', '核验完成', 3, '张复核', '复核完成，子状态变更为已归档', past),
        ('treatment_card', 7, '操作拦截-已归档', '核验完成', '核验完成', 1, '李小雅', '已归档记录禁止补正证据（模拟越权尝试）', past),
        ('treatment_card', 7, '操作拦截-已归档', '核验完成', '核验完成', 2, '王审核', '已归档记录禁止退回补正（模拟越权尝试）', past),
        ('treatment_card', 7, '操作拦截-已归档', '核验完成', '核验完成', 2, '王审核', '已归档记录禁止删除附件（模拟越权尝试）', past),
    ]
    c.executemany(
        """INSERT INTO processing_logs
        (business_type, business_id, action, old_status, new_status, operator_id, operator_name, remark, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        logs
    )

    notes = [
        (1, '上传附件：客户签字确认单.jpg', 1, '李小雅', past),
        (1, '上传附件：服务现场照.jpg', 1, '李小雅', past),
        (2, '创建时无证据材料，自动标记为缺证据', 1, '李小雅', past),
        (3, '客户签字清晰，服务照片完整，同意核验通过', 2, '王审核', past),
        (3, '上传附件：完成确认单.pdf', 2, '王审核', past),
        (3, '已复核，流程合规，归档完成', 3, '张复核', past),
        (3, '归档后的越权尝试：登记员尝试登记消耗，系统已拦截并写入异常原因', 2, '王审核', past),
        (3, '归档后的越权尝试：审核主管尝试办理核验，系统已拦截并写入异常原因', 2, '王审核', past),
        (3, '归档包追溯：店长查看归档包，确认越权拦截记录完整', 4, '陈店长', past),
        (3, '越权拦截口径：interception_count/anomaly_causes 统计 cause_type=越权操作，latest_cause 取最新一条，列表/详情/归档包三端数据口径统一', 4, '陈店长', past),
        (4, '附件为旧版确认单，需客户重新签字后再次提交核验', 2, '王审核', past),
        (4, '上传附件：旧确认单.jpg（待客户重新签字替换）', 1, '李小雅', past),
        (5, '剩余提醒：仅剩2次，需跟进客户预约续卡', 1, '李小雅', past),
        (5, '上传附件：客户签字.jpg', 1, '李小雅', past),
        (6, '核验时发现数据版本冲突，需刷新重试', 2, '王审核', past),
        (7, '新开卡流程规范，同意核验', 2, '王审核', past),
        (7, '上传附件：新开卡确认单.jpg', 1, '李小雅', past),
        (7, '复核完成，归档', 3, '张复核', past),
        (7, '归档后的越权尝试：登记员尝试补正证据，系统已拦截并写入异常原因', 3, '张复核', past),
        (7, '归档后的越权尝试：审核主管尝试退回补正，系统已拦截并写入异常原因', 3, '张复核', past),
        (7, '归档包追溯：复核负责人查看归档包，确认越权拦截记录完整', 3, '张复核', past),
    ]
    c.executemany(
        "INSERT INTO audit_notes (card_id, content, operator_id, operator_name, created_at) VALUES (?, ?, ?, ?, ?)",
        notes
    )

    causes = [
        (2, '缺证据', 'evidence_json 为空，缺少客户签字确认单和服务现场照片，核验被拦截（剩余提醒缺记录时不能悄悄放行）', 2, '王审核', past),
        (4, '退回补正', '附件为旧确认单，客户未重新签字确认，退回补正', 2, '王审核', past),
        (5, '逾期', '疗程卡有效期已过（截止日' + overdue + '），逾期单据不可整批放行，需单独处理', 2, '王审核', past),
        (5, '缺证据', '逾期期间证据可能失效，需重新确认', 2, '王审核', past),
        (6, '状态冲突', '数据版本号不一致，当前页面数据为旧版本，请刷新后重试', 2, '王审核', past),
        (3, '越权操作', '已归档记录禁止登记消耗（越权尝试被拦截）', 1, '李小雅', past),
        (3, '越权操作', '已归档记录禁止上传附件（越权尝试被拦截）', 1, '李小雅', past),
        (3, '越权操作', '已归档记录禁止办理核验（越权尝试被拦截）', 2, '王审核', past),
        (7, '越权操作', '已归档记录禁止补正证据（越权尝试被拦截）', 1, '李小雅', past),
        (7, '越权操作', '已归档记录禁止退回补正（越权尝试被拦截）', 2, '王审核', past),
        (7, '越权操作', '已归档记录禁止删除附件（越权尝试被拦截）', 2, '王审核', past),
    ]
    c.executemany(
        "INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        causes
    )

    conn.commit()
