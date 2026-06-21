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
                updated_at TEXT NOT NULL DEFAULT (datetime('now')),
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
                (1, "MO-2026-0001", "2026春季新闻图片素材版权申请", "新华社供图2026Q1", "已核验版权合同", "待归档使用记录", "草稿", "register01", 1, None, "register01"),
                (2, "MO-2026-0002", "财经频道授权视频素材申请", "央视财经2026视频库", None, None, "待复核", "auditor01", 2, "请补充授权期限", "register01"),
                (3, "MO-2026-0003", "体育赛事直播图片归档", "中新社体育组", "已核验赛事授权书", "已写入归档系统", "已归档", None, 3, "复核通过归档完成", "register01"),
                (4, "MO-2026-0004", "国际新闻专题素材补正", "路透社2026国际专题", None, None, "草稿", "register01", 2, "缺版权证明材料请补正", "register01"),
                (5, "MO-2026-0005", "超时未处理-文化栏目素材", "文化类版权图库2026", None, None, "待复核", "auditor01", 1, "超期待办理，请尽快处理", "register01"),
                (6, "MO-2026-0006", "科技频道素材申请-状态冲突样例", "科技媒体联盟2026", "核验中", "使用记录待提交", "待复核", "reviewer01", 3, "办理与复核状态冲突需确认", "register01"),
                (7, "MO-2026-0007", "越权拦截演示-已归档不可操作", "人民网2026年度图集", "已核验完整授权链", "已完成全量归档", "已归档", None, 4, "已正式归档，任何角色不可再修改", "register01"),
                (8, "MO-2026-0008", "缺料待补正-农业报道素材", "农业农村部新闻图片库", None, None, "草稿", "register01", 2, "缺少授权委托书，请补正后重新提交", "register01"),
                (9, "MO-2026-0009", "审核主管办理中-教育专题", "教育部新闻办2026", "已核验合作协议", "使用记录整理中", "待复核", "auditor01", 2, "办理中，授权核验已完善", "register01"),
                (10, "MO-2026-010", "待复核负责人最终复核-环保专题", "生态环境部宣传中心", "已核验全部授权文件", "使用归档记录齐备", "待复核", "reviewer01", 3, "办理完成，待复核负责人最终复核归档", "register01"),
                (11, "MO-IMPORT-RETRY-NEW", "重试新增成功样例", "重试后新增成功", None, None, "草稿", "register01", 1, None, "register01"),
            ]
            cur.executemany(
                """INSERT INTO material_orders
                   (id, order_no, title, copyright_material, auth_verification, usage_archive, status,
                    current_handler, version, auditor_remark, created_by)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                demo_orders
            )

            demo_trails = [
                (1, "MO-2026-0001", "创建", None, "草稿", "register01", "登记员", "素材申请单创建"),
                (2, "MO-2026-0002", "创建", None, "草稿", "register01", "登记员", "素材申请单创建"),
                (2, "MO-2026-0002", "提交复核", "草稿", "待复核", "register01", "登记员", "登记员提交审核主管复核"),
                (3, "MO-2026-0003", "创建", None, "草稿", "register01", "登记员", "素材申请单创建"),
                (3, "MO-2026-0003", "提交复核", "草稿", "待复核", "register01", "登记员", "登记员提交审核主管复核"),
                (3, "MO-2026-0003", "办理完成", "待复核", "待复核", "auditor01", "审核主管", "已完善版权核验及使用归档，转复核负责人"),
                (3, "MO-2026-0003", "复核归档", "待复核", "已归档", "reviewer01", "复核负责人", "复核通过，完成归档"),
                (4, "MO-2026-0004", "创建", None, "草稿", "register01", "登记员", "素材申请单创建"),
                (4, "MO-2026-0004", "提交复核", "草稿", "待复核", "register01", "登记员", "登记员提交审核主管复核"),
                (4, "MO-2026-0004", "退回补正", "待复核", "草稿", "auditor01", "审核主管", "缺版权证明材料，请补正后重新提交"),
                (5, "MO-2026-0005", "创建", None, "草稿", "register01", "登记员", "素材申请单创建"),
                (5, "MO-2026-0005", "提交复核", "草稿", "待复核", "register01", "登记员", "登记员提交审核主管复核"),
                (6, "MO-2026-0006", "创建", None, "草稿", "register01", "登记员", "素材申请单创建"),
                (6, "MO-2026-0006", "提交复核", "草稿", "待复核", "register01", "登记员", "登记员提交审核主管复核"),
                (6, "MO-2026-0006", "办理完成", "待复核", "待复核", "auditor01", "审核主管", "审核主管办理完成，转复核负责人"),
                (6, "MO-2026-0006", "越权操作尝试（拦截）", "待复核", "待复核", "register01", "登记员", "状态冲突：登记员试图越权修改待复核申请单，被权限校验拦截"),
                (7, "MO-2026-0007", "创建", None, "草稿", "register01", "登记员", "素材申请单创建"),
                (7, "MO-2026-0007", "提交复核", "草稿", "待复核", "register01", "登记员", "登记员提交审核主管复核"),
                (7, "MO-2026-0007", "办理完成", "待复核", "待复核", "auditor01", "审核主管", "审核主管完成办理"),
                (7, "MO-2026-0007", "越权操作尝试（拦截）", "待复核", "待复核", "auditor01", "审核主管", "越权拦截：审核主管不能替代复核负责人归档"),
                (7, "MO-2026-0007", "复核归档", "待复核", "已归档", "reviewer01", "复核负责人", "复核通过，正式完成归档"),
                (8, "MO-2026-0008", "创建", None, "草稿", "register01", "登记员", "素材申请单创建"),
                (8, "MO-2026-0008", "提交复核", "草稿", "待复核", "register01", "登记员", "登记员提交审核主管复核"),
                (8, "MO-2026-0008", "退回补正", "待复核", "草稿", "auditor01", "审核主管", "缺少授权委托书，请补正后重新提交"),
                (9, "MO-2026-0009", "创建", None, "草稿", "register01", "登记员", "素材申请单创建"),
                (9, "MO-2026-0009", "提交复核", "草稿", "待复核", "register01", "登记员", "登记员提交审核主管复核"),
                (9, "MO-2026-0009", "保存办理信息", "待复核", "待复核", "auditor01", "审核主管", "补充授权核验信息"),
                (10, "MO-2026-010", "创建", None, "草稿", "register01", "登记员", "素材申请单创建"),
                (10, "MO-2026-010", "提交复核", "草稿", "待复核", "register01", "登记员", "登记员提交审核主管复核"),
                (10, "MO-2026-010", "办理完成", "待复核", "待复核", "auditor01", "审核主管", "办理完成，转复核负责人最终复核"),
                (3, "MO-2026-0003", "导入重试覆盖", "已归档", "已归档", "register01", "登记员", "重试记录ID：4，分支：覆盖，原结果：conflict/failed→overwrite/success"),
                (11, "MO-IMPORT-RETRY-NEW", "导入重试创建", None, "草稿", "register01", "登记员", "重试记录ID：7，分支：新增，原结果：error/failed→new/success"),
            ]
            cur.executemany(
                """INSERT INTO audit_trails
                   (order_id, order_no, action, from_status, to_status, operator, operator_role, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                demo_trails
            )

            demo_batches = [
                (1, "BATCH-DEMO-001", 7, 4, 2, 2, "register01"),
            ]
            cur.executemany(
                """INSERT INTO import_batches
                   (id, batch_no, total_count, success_count, failed_count, conflict_count, created_by)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                demo_batches
            )

            demo_import_records = [
                (1, 1, "MO-IMPORT-DEMO-01", 0, "success", "new", None, 0,
                 '{"order_no":"MO-IMPORT-DEMO-01","title":"批量导入演示-新增成功","copyright_material":"演示版权来源A"}'),
                (2, 1, "MO-IMPORT-DEMO-02", 1, "success", "new", None, 0,
                 '{"order_no":"MO-IMPORT-DEMO-02","title":"批量导入演示-新增成功2","copyright_material":"演示版权来源B"}'),
                (3, 1, "MO-2026-0001", 2, "skipped", "conflict", "已跳过冲突（单号已存在）", 0,
                 '{"order_no":"MO-2026-0001","title":"覆盖冲突示例-春季新闻"}'),
                (4, 1, "MO-2026-0003", 3, "success", "overwrite",
                 "冲突重试：首次失败→重试覆盖成功（覆盖模式）", 1,
                 '{"order_no":"MO-2026-0003","title":"已归档素材-冲突重试后覆盖成功","copyright_material":"重试覆盖成功案例"}'),
                (5, 1, "MO-BAD-ROW", 4, "failed", "invalid",
                 "必填字段缺失：缺少title → 第1次重试失败：仍缺title → 第2次重试失败：仍缺title", 2,
                 '{"order_no":"MO-BAD-ROW"}'),
                (6, 1, "MO-2026-0007", 5, "failed", "conflict",
                 "冲突重试：首次导入冲突（已归档，不可覆盖）→ 第1次重试失败：状态为已归档不可覆盖", 1,
                 '{"order_no":"MO-2026-0007","title":"已归档-冲突待重试","copyright_material":"冲突重试待处理"}'),
                (7, 1, "MO-IMPORT-RETRY-NEW", 6, "success", "new",
                 "首次导入失败：未知异常 → 重试成功", 1,
                 '{"order_no":"MO-IMPORT-RETRY-NEW","title":"重试新增成功样例","copyright_material":"重试后新增成功"}'),
            ]
            cur.executemany(
                """INSERT INTO import_records
                   (id, batch_id, order_no, row_index, status, result_type, error_message, retry_count, payload)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                demo_import_records
            )

        conn.commit()
    finally:
        conn.close()
