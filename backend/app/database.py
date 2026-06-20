import sqlite3
import os
from pathlib import Path
from contextlib import contextmanager

DB_DIR = Path(__file__).parent / "data"
DB_PATH = DB_DIR / "material_orders.db"


def ensure_db_dir():
    DB_DIR.mkdir(parents=True, exist_ok=True)


def get_connection():
    ensure_db_dir()
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def transaction():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    ensure_db_dir()
    conn = get_connection()
    try:
        cur = conn.cursor()

        cur.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                full_name TEXT NOT NULL,
                role TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS material_orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_no TEXT UNIQUE NOT NULL,
                title TEXT NOT NULL,
                copyright_material TEXT,
                auth_verification TEXT,
                usage_archive TEXT,
                status TEXT NOT NULL DEFAULT '草稿',
                current_handler TEXT,
                version INTEGER NOT NULL DEFAULT 1,
                auditor_remark TEXT,
                created_by TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS audit_trails (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL,
                order_no TEXT NOT NULL,
                action TEXT NOT NULL,
                from_status TEXT,
                to_status TEXT,
                operator TEXT NOT NULL,
                operator_role TEXT NOT NULL,
                remark TEXT,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (order_id) REFERENCES material_orders(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS import_batches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                batch_no TEXT UNIQUE NOT NULL,
                total_count INTEGER NOT NULL DEFAULT 0,
                success_count INTEGER NOT NULL DEFAULT 0,
                failed_count INTEGER NOT NULL DEFAULT 0,
                conflict_count INTEGER NOT NULL DEFAULT 0,
                created_by TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS import_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                batch_id INTEGER NOT NULL,
                order_no TEXT NOT NULL,
                row_index INTEGER,
                status TEXT NOT NULL,
                result_type TEXT NOT NULL,
                error_message TEXT,
                retry_count INTEGER NOT NULL DEFAULT 0,
                payload TEXT,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (batch_id) REFERENCES import_batches(id) ON DELETE CASCADE
            )
        """)

        cur.execute("SELECT COUNT(*) FROM users")
        if cur.fetchone()[0] == 0:
            demo_users = [
                ("register01", "123456", "素材申请登记员-小王", "登记员"),
                ("auditor01", "123456", "素材申请审核主管-李主管", "审核主管"),
                ("reviewer01", "123456", "新闻采编中心复核负责人-张总编", "复核负责人"),
            ]
            cur.executemany(
                "INSERT INTO users (username, password, full_name, role) VALUES (?, ?, ?, ?)",
                demo_users
            )

        cur.execute("SELECT COUNT(*) FROM material_orders")
        if cur.fetchone()[0] == 0:
            demo_orders = [
                ("MO-2026-0001", "2026春季新闻图片素材版权申请", "新华社供图2026Q1", "已核验版权合同", "待归档使用记录", "草稿", "register01", 1, None, "register01"),
                ("MO-2026-0002", "财经频道授权视频素材申请", "央视财经2026视频库", None, None, "待复核", "auditor01", 2, "请补充授权期限", "register01"),
                ("MO-2026-0003", "体育赛事直播图片归档", "中新社体育组", "已核验赛事授权书", "已写入归档系统", "已归档", None, 3, "复核通过归档完成", "register01"),
                ("MO-2026-0004", "国际新闻专题素材补正", "路透社2026国际专题", None, None, "草稿", "register01", 2, "缺版权证明材料请补正", "register01"),
                ("MO-2026-0005", "超时未处理-文化栏目素材", "文化类版权图库2026", None, None, "草稿", "auditor01", 1, None, "register01"),
                ("MO-2026-0006", "科技频道素材申请-状态冲突样例", "科技媒体联盟2026", "核验中", "使用记录待提交", "待复核", "reviewer01", 3, "办理与复核状态冲突需确认", "register01"),
            ]
            cur.executemany(
                """INSERT INTO material_orders
                   (order_no, title, copyright_material, auth_verification, usage_archive, status,
                    current_handler, version, auditor_remark, created_by)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                demo_orders
            )

            for i, (order_no, title, *_) in enumerate(demo_orders, 1):
                trails = []
                trails.append((i, order_no, "创建", None, "草稿", "register01", "登记员", "素材申请单创建"))
                if i >= 2:
                    trails.append((i, order_no, "提交复核", "草稿", "待复核", "register01", "登记员", "登记员提交审核主管复核"))
                if i == 3:
                    trails.append((i, order_no, "办理完成", "待复核", "待复核", "auditor01", "审核主管", "已完善版权核验及使用归档"))
                    trails.append((i, order_no, "复核归档", "待复核", "已归档", "reviewer01", "复核负责人", "复核通过，完成归档"))
                if i == 4:
                    trails.append((i, order_no, "退回补正", "待复核", "草稿", "auditor01", "审核主管", "缺版权证明材料，请补正后重新提交"))
                cur.executemany(
                    """INSERT INTO audit_trails
                       (order_id, order_no, action, from_status, to_status, operator, operator_role, remark)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    trails
                )

        conn.commit()
    finally:
        conn.close()
