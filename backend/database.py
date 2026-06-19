import os
import sqlite3

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "repair.db")


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = get_db()
    cursor = conn.cursor()

    cursor.executescript("""
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('service_staff', 'dispatcher', 'manager')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS repair_orders (
    id TEXT PRIMARY KEY,
    order_no TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    product_model TEXT NOT NULL DEFAULT '',
    fault_desc TEXT NOT NULL DEFAULT '',
    repair_reason TEXT NOT NULL DEFAULT '',
    responsibility TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'dispatching', 'reviewing', 'confirmed', 'exception', 'returned')),
    exception_type TEXT CHECK(exception_type IN ('material', 'permission', 'timeout', 'status_conflict')),
    assignee TEXT,
    creator_id TEXT NOT NULL REFERENCES users(id),
    deadline TEXT,
    batch_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES repair_orders(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    file_path TEXT NOT NULL,
    uploaded_by TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS process_records (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES repair_orders(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    operator_id TEXT NOT NULL REFERENCES users(id),
    operator_name TEXT NOT NULL,
    role TEXT NOT NULL,
    remark TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_notes (
    id TEXT PRIMARY KEY,
    order_id TEXT REFERENCES repair_orders(id) ON DELETE SET NULL,
    batch_id TEXT,
    content TEXT NOT NULL,
    operator_id TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS exception_reasons (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES repair_orders(id) ON DELETE CASCADE,
    exception_type TEXT NOT NULL CHECK(exception_type IN ('material', 'permission', 'timeout', 'status_conflict')),
    description TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS import_batches (
    id TEXT PRIMARY KEY,
    batch_id TEXT UNIQUE NOT NULL,
    filename TEXT NOT NULL,
    operator_id TEXT NOT NULL REFERENCES users(id),
    total_count INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS import_details (
    id TEXT PRIMARY KEY,
    batch_id TEXT NOT NULL REFERENCES import_batches(batch_id) ON DELETE CASCADE,
    row_number INTEGER NOT NULL,
    order_no TEXT,
    customer_name TEXT,
    product_model TEXT,
    fault_desc TEXT,
    repair_reason TEXT,
    deadline TEXT,
    import_status TEXT NOT NULL CHECK(import_status IN ('success', 'failed')),
    fail_reason TEXT,
    fail_type TEXT CHECK(fail_type IN ('material', 'permission', 'timeout', 'status_conflict')),
    order_id TEXT REFERENCES repair_orders(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON repair_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_creator ON repair_orders(creator_id);
CREATE INDEX IF NOT EXISTS idx_orders_batch ON repair_orders(batch_id);
CREATE INDEX IF NOT EXISTS idx_records_order ON process_records(order_id);
CREATE INDEX IF NOT EXISTS idx_audit_batch ON audit_notes(batch_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_order ON exception_reasons(order_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_type ON exception_reasons(exception_type);
CREATE INDEX IF NOT EXISTS idx_import_batches_time ON import_batches(created_at);
CREATE INDEX IF NOT EXISTS idx_import_details_batch ON import_details(batch_id);
CREATE INDEX IF NOT EXISTS idx_import_details_fail ON import_details(fail_type);
""")

    cursor.executemany(
        "INSERT OR IGNORE INTO users (id, username, password_hash, role) VALUES (?, ?, ?, ?)",
        [
            ("u1", "kefu01", "demo123", "service_staff"),
            ("u2", "diaodu01", "demo123", "dispatcher"),
            ("u3", "jingli01", "demo123", "manager"),
        ],
    )

    demo_orders = [
        ("ro1", "WX-2024-0001", "张三", "XL-2000", "电机异响", "首次维修后问题未解决", None, "pending", None, None, "u1", "2025-06-18T09:00:00", "2025-06-18T09:00:00", "2025-06-25T09:00:00", None),
        ("ro2", "WX-2024-0002", "李四", "MK-500", "控制系统故障", "返修后仍无法启动", None, "dispatching", None, "王师傅", "u1", "2025-06-15T10:30:00", "2025-06-16T08:00:00", "2025-06-22T10:30:00", None),
        ("ro3", "WX-2024-0003", "王五", "ZL-100", "液压泄漏", "密封件更换后再次泄漏", "供应商材料问题", "reviewing", None, "赵师傅", "u1", "2025-06-10T14:00:00", "2025-06-12T16:00:00", "2025-06-17T14:00:00", None),
        ("ro4", "WX-2024-0004", "赵六", "HP-3000", "电路板烧毁", "维修后电路板再次故障", "操作不当", "confirmed", None, "刘师傅", "u1", "2025-06-01T08:00:00", "2025-06-05T17:00:00", "2025-06-08T08:00:00", None),
        ("ro5", "WX-2024-0005", "钱七", "TT-800", "传感器失灵", "传感器校准后仍失灵", None, "exception", "material", None, "u1", "2025-06-12T11:00:00", "2025-06-14T09:00:00", "2025-06-19T11:00:00", None),
        ("ro6", "WX-2024-0006", "孙八", "RB-600", "传动异响", "传动部件更换后异响重现", None, "returned", "timeout", None, "u1", "2025-06-05T15:00:00", "2025-06-13T10:00:00", "2025-06-12T15:00:00", None),
    ]
    cursor.executemany(
        """INSERT OR IGNORE INTO repair_orders
        (id, order_no, customer_name, product_model, fault_desc, repair_reason, responsibility,
         status, exception_type, assignee, creator_id, created_at, updated_at, deadline, batch_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        demo_orders,
    )

    demo_records = [
        ("pr1", "ro1", "create", "u1", "客服专员", "service_staff", "创建返修工单", "2025-06-18T09:00:00"),
        ("pr2", "ro2", "create", "u1", "客服专员", "service_staff", "创建返修工单", "2025-06-15T10:30:00"),
        ("pr3", "ro2", "dispatch", "u2", "调度员", "dispatcher", "指派王师傅处理", "2025-06-16T08:00:00"),
        ("pr4", "ro3", "create", "u1", "客服专员", "service_staff", "创建返修工单", "2025-06-10T14:00:00"),
        ("pr5", "ro3", "dispatch", "u2", "调度员", "dispatcher", "指派赵师傅处理，判定责任为供应商材料问题", "2025-06-12T10:00:00"),
        ("pr6", "ro3", "review_submit", "u2", "调度员", "dispatcher", "提交复核", "2025-06-12T16:00:00"),
        ("pr7", "ro4", "create", "u1", "客服专员", "service_staff", "创建返修工单", "2025-06-01T08:00:00"),
        ("pr8", "ro4", "dispatch", "u2", "调度员", "dispatcher", "指派刘师傅处理，判定责任为操作不当", "2025-06-02T09:00:00"),
        ("pr9", "ro4", "review_submit", "u2", "调度员", "dispatcher", "提交复核", "2025-06-03T14:00:00"),
        ("pr10", "ro4", "confirm", "u3", "服务经理", "manager", "确认办结", "2025-06-05T17:00:00"),
        ("pr11", "ro5", "create", "u1", "客服专员", "service_staff", "创建返修工单", "2025-06-12T11:00:00"),
        ("pr12", "ro5", "mark_exception", "u2", "调度员", "dispatcher", "标记异常：缺料", "2025-06-14T09:00:00"),
        ("pr13", "ro6", "create", "u1", "客服专员", "service_staff", "创建返修工单", "2025-06-05T15:00:00"),
        ("pr14", "ro6", "mark_exception", "u2", "调度员", "dispatcher", "标记异常：超时", "2025-06-13T10:00:00"),
        ("pr15", "ro6", "return", "u3", "服务经理", "manager", "退回补正", "2025-06-13T11:00:00"),
    ]
    cursor.executemany(
        "INSERT OR IGNORE INTO process_records (id, order_id, action, operator_id, operator_name, role, remark, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        demo_records,
    )

    demo_exceptions = [
        ("ex1", "ro5", "material", "缺少关键配件，无法完成维修", "2025-06-14T09:00:00"),
        ("ex2", "ro6", "timeout", "工单处理超时，已超出规定时限", "2025-06-13T10:00:00"),
    ]
    cursor.executemany(
        "INSERT OR IGNORE INTO exception_reasons (id, order_id, exception_type, description, created_at) VALUES (?, ?, ?, ?, ?)",
        demo_exceptions,
    )

    demo_audit = [
        ("an1", None, "batch_001", "批量导入3条返修工单，2条成功，1条校验失败", "u1", "2025-06-18T09:00:00"),
        ("an2", "ro5", None, "工单WX-2024-0005标记异常：缺料", "u2", "2025-06-14T09:00:00"),
        ("an3", "ro6", None, "工单WX-2024-0006标记异常：超时后退回补正", "u3", "2025-06-13T11:00:00"),
    ]
    cursor.executemany(
        "INSERT OR IGNORE INTO audit_notes (id, order_id, batch_id, content, operator_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        demo_audit,
    )

    demo_attachments = [
        ("at1", "ro1", "故障现场照片.jpg", "/uploads/at1_故障现场照片.jpg", "u1", "2025-06-18T09:05:00"),
        ("at2", "ro2", "维修检测报告.pdf", "/uploads/at2_维修检测报告.pdf", "u1", "2025-06-15T11:00:00"),
        ("at3", "ro3", "配件采购单.xlsx", "/uploads/at3_配件采购单.xlsx", "u2", "2025-06-11T14:30:00"),
        ("at4", "ro5", "缺料说明文档.docx", "/uploads/at4_缺料说明文档.docx", "u2", "2025-06-14T09:10:00"),
    ]
    cursor.executemany(
        "INSERT OR IGNORE INTO attachments (id, order_id, filename, file_path, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        demo_attachments,
    )

    demo_batches = [
        ("ib1", "batch_001", "20250618批量返修工单.csv", "u1", 3, 2, 1, "2025-06-18T09:00:00"),
        ("ib2", "batch_002", "20250617售后工单导入.csv", "u1", 5, 4, 1, "2025-06-17T14:30:00"),
    ]
    cursor.executemany(
        "INSERT OR IGNORE INTO import_batches (id, batch_id, filename, operator_id, total_count, success_count, failed_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        demo_batches,
    )

    demo_details = [
        ("id1", "batch_001", 2, "WX-2024-0007", "测试客户A", "型号A", "故障A", "返修原因A", "2025-06-25T09:00:00", "success", None, None, "ro1"),
        ("id2", "batch_001", 3, "WX-2024-0008", "测试客户B", "型号B", "故障B", "返修原因B", "2025-06-30T09:00:00", "success", None, None, "ro2"),
        ("id3", "batch_001", 4, "WX-2024-0009", "测试客户C", "型号C", "故障C", "返修原因C", "2025-06-10T09:00:00", "failed", "截止时间已逾期", "timeout", "ro5"),
        ("id4", "batch_002", 2, "WX-2024-0010", "客户D", "型号D", "故障D", "返修原因D", "2025-06-28T09:00:00", "success", None, None, "ro3"),
        ("id5", "batch_002", 3, "WX-2024-0011", "客户E", "型号E", "故障E", "返修原因E", "2025-07-05T09:00:00", "success", None, None, "ro4"),
        ("id6", "batch_002", 4, "WX-2024-0012", "客户F", "型号F", "故障F", "返修原因F", "2025-07-10T09:00:00", "success", None, None, "ro6"),
        ("id7", "batch_002", 5, "WX-2024-0013", "客户G", "型号G", "故障G", "返修原因G", "2025-07-15T09:00:00", "success", None, None, "ro1"),
        ("id8", "batch_002", 6, "WX-2024-0014", "客户H", "型号H", "故障H", "返修原因H", "2025-07-20T09:00:00", "failed", "检测到缺料标记", "material", "ro5"),
    ]
    cursor.executemany(
        """INSERT OR IGNORE INTO import_details
        (id, batch_id, row_number, order_no, customer_name, product_model, fault_desc, repair_reason, deadline,
         import_status, fail_reason, fail_type, order_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        demo_details,
    )

    conn.commit()
    conn.close()
