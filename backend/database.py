import os
import sqlite3

DB_PATH = os.path.join(os.path.dirname(__file__), "data", "rectify.db")


def get_connection():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def dict_from_row(row):
    if row is None:
        return None
    return dict(row)


def init_db():
    conn = get_connection()
    cur = conn.cursor()

    cur.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL,
            display_name TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS rectification_orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_no TEXT UNIQUE NOT NULL,
            customer_name TEXT NOT NULL,
            test_item TEXT NOT NULL,
            original_result TEXT,
            rectification_requirement TEXT,
            retest_date TEXT,
            retest_result TEXT,
            status TEXT NOT NULL DEFAULT 'pending_review',
            sampler_id INTEGER,
            supervisor_id INTEGER,
            project_manager_id INTEGER,
            evidence TEXT DEFAULT '',
            exception_reason TEXT DEFAULT '',
            import_source TEXT DEFAULT 'online',
            batch_no TEXT DEFAULT '',
            correction_note TEXT DEFAULT '',
            created_at TEXT DEFAULT (datetime('now','localtime')),
            updated_at TEXT DEFAULT (datetime('now','localtime')),
            FOREIGN KEY (sampler_id) REFERENCES users(id),
            FOREIGN KEY (supervisor_id) REFERENCES users(id),
            FOREIGN KEY (project_manager_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS import_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            batch_no TEXT NOT NULL,
            order_no TEXT NOT NULL,
            import_data TEXT NOT NULL,
            status TEXT DEFAULT 'pending_review',
            created_at TEXT DEFAULT (datetime('now','localtime')),
            FOREIGN KEY (order_no) REFERENCES rectification_orders(order_no)
        );

        CREATE TABLE IF NOT EXISTS discrepancy_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL,
            field_name TEXT NOT NULL,
            online_value TEXT,
            import_value TEXT,
            resolved INTEGER DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now','localtime')),
            FOREIGN KEY (order_id) REFERENCES rectification_orders(id)
        );

        CREATE TABLE IF NOT EXISTS operation_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL,
            operator_id INTEGER NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            detail TEXT DEFAULT '',
            created_at TEXT DEFAULT (datetime('now','localtime')),
            FOREIGN KEY (order_id) REFERENCES rectification_orders(id),
            FOREIGN KEY (operator_id) REFERENCES users(id)
        );
    """)

    cur.execute("SELECT COUNT(*) as cnt FROM users")
    if cur.fetchone()["cnt"] == 0:
        cur.executemany(
            "INSERT INTO users (username, password, role, display_name) VALUES (?, ?, ?, ?)",
            [
                ("sampler1", "123456", "sampler", "采样员-张三"),
                ("sampler2", "123456", "sampler", "采样员-李四"),
                ("supervisor1", "123456", "supervisor", "检测主管-王五"),
                ("supervisor2", "123456", "supervisor", "检测主管-赵六"),
                ("pm1", "123456", "pm", "项目负责人-陈七"),
                ("pm2", "123456", "pm", "项目负责人-孙八"),
            ],
        )

    cur.execute("SELECT COUNT(*) as cnt FROM rectification_orders")
    if cur.fetchone()["cnt"] == 0:
        cur.executemany(
            """INSERT INTO rectification_orders
            (order_no, customer_name, test_item, original_result, rectification_requirement,
             retest_date, retest_result, status, sampler_id, supervisor_id, project_manager_id,
             evidence, exception_reason, import_source, batch_no, correction_note)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            [
                ("ZGCS-2026-001", "华泰化工有限公司", "废水COD", "超标(320mg/L)", "限期整改并复测",
                 "2026-05-20", "达标(85mg/L)", "synced", 1, 3, 5,
                 "复测报告-001.pdf;现场照片-001.jpg", "", "online", "", ""),

                ("ZGCS-2026-002", "鑫源电镀厂", "废气镍排放", "超标(0.8mg/m³)", "安装净化设施后复测",
                 "2026-06-10", "", "pending_review", 1, 3, 5,
                 "现场照片-002.jpg", "缺复测报告", "online", "", ""),

                ("ZGCS-2026-003", "绿洲建材集团", "噪声厂界", "超标(昼间68dB)", "增设隔音墙后复测",
                 "2026-04-15", "", "pending_review", 2, 4, 6,
                 "", "逾期未复测-复测安排已超期", "online", "", ""),

                ("ZGCS-2026-004", "永丰造纸厂", "废水SS", "超标(180mg/L)", "完善沉淀工艺后复测",
                 "2026-06-25", "仍超标(120mg/L)", "pending_review", 2, 3, 5,
                 "复测报告-004.pdf", "复测仍不达标需退回补正", "online", "", "补正：需补充三次连续监测数据"),

                ("ZGCS-2026-005", "明达印染公司", "废气VOCs", "超标(45mg/m³)", "升级处理设备后复测",
                 "2026-06-05", "达标(18mg/m³)", "review_passed", 1, 4, 6,
                 "复测报告-005.pdf;检测记录-005.xlsx", "", "import", "BATCH-2026-001", ""),

                ("ZGCS-2026-006", "昌盛食品加工厂", "废水氨氮", "超标(28mg/L)", "改造生化池后复测",
                 "2026-06-18", "达标(12mg/L)", "pending_review", 2, 3, 5,
                 "复测报告-006.pdf", "状态冲突：线上已审核通过但导入数据仍为待审核", "import", "BATCH-2026-001", ""),

                ("ZGCS-2026-007", "恒通矿业集团", "废水总磷", "超标(4.5mg/L)", "完善除磷工艺后复测",
                 "2026-07-01", "", "pending_review", 1, 4, 6,
                 "", "待采样复测", "online", "", ""),

                ("ZGCS-2026-008", "新锐电子科技", "废气铅排放", "超标(0.12mg/m³)", "更换除尘设备后复测",
                 "2026-06-30", "达标(0.03mg/m³)", "review_passed", 2, 3, 5,
                 "复测报告-008.pdf;现场照片-008.jpg;设备验收单.pdf", "", "online", "", ""),
            ],
        )

    cur.execute("SELECT COUNT(*) as cnt FROM discrepancy_logs")
    if cur.fetchone()["cnt"] == 0:
        cur.executemany(
            """INSERT INTO discrepancy_logs
            (order_id, field_name, online_value, import_value, resolved)
            VALUES (?, ?, ?, ?, ?)""",
            [
                (5, "retest_result", "", "达标(18mg/m³)", 0),
                (5, "import_source", "online", "import", 0),
                (6, "status", "review_passed", "pending_review", 0),
                (6, "retest_date", "2026-06-20", "2026-06-18", 0),
                (6, "evidence", "复测报告-006.pdf", "复测报告-006.pdf;补充数据.xlsx", 0),
            ],
        )

    cur.execute("SELECT COUNT(*) as cnt FROM import_records")
    if cur.fetchone()["cnt"] == 0:
        cur.executemany(
            """INSERT INTO import_records
            (batch_no, order_no, import_data, status)
            VALUES (?, ?, ?, ?)""",
            [
                ("BATCH-2026-001", "ZGCS-2026-005",
                 '{"retest_result":"达标(18mg/m³)","import_source":"import"}', "review_passed"),
                ("BATCH-2026-001", "ZGCS-2026-006",
                 '{"status":"pending_review","retest_date":"2026-06-18","evidence":"复测报告-006.pdf;补充数据.xlsx"}', "pending_review"),
            ],
        )

    conn.commit()
    conn.close()
