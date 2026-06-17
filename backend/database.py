import aiosqlite
import os
from datetime import datetime, timezone
from contextlib import asynccontextmanager
from typing import AsyncGenerator, Optional

from config import settings


def get_db_path() -> str:
    db_dir = os.path.dirname(settings.DATABASE_URL)
    if db_dir and not os.path.exists(db_dir):
        os.makedirs(db_dir, exist_ok=True)
    return settings.DATABASE_URL


@asynccontextmanager
async def get_db() -> AsyncGenerator[aiosqlite.Connection, None]:
    conn = await aiosqlite.connect(get_db_path())
    conn.row_factory = aiosqlite.Row
    try:
        yield conn
        await conn.commit()
    except Exception:
        await conn.rollback()
        raise
    finally:
        await conn.close()


async def init_db() -> None:
    async with get_db() as db:
        await db.execute("PRAGMA journal_mode=WAL;")
        await db.execute("PRAGMA foreign_keys=ON;")

        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('registrar', 'supervisor', 'reviewer')),
                real_name TEXT NOT NULL,
                department TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
            """
        )

        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS manuscripts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                manuscript_no TEXT UNIQUE NOT NULL,
                title TEXT NOT NULL,
                author TEXT NOT NULL,
                category TEXT NOT NULL,
                word_count INTEGER NOT NULL DEFAULT 0,
                submission_date TEXT NOT NULL,
                deadline TEXT,
                status TEXT NOT NULL DEFAULT 'pending_review'
                    CHECK(status IN ('pending_review', 'review_passed', 'synced', 'returned_for_correction')),
                current_handler_role TEXT
                    CHECK(current_handler_role IN ('registrar', 'supervisor', 'reviewer')),
                version INTEGER NOT NULL DEFAULT 1,
                is_overdue INTEGER NOT NULL DEFAULT 0,
                evidence_count INTEGER NOT NULL DEFAULT 0,
                created_by INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                updated_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (created_by) REFERENCES users(id)
            )
            """
        )

        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS operations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                manuscript_id INTEGER NOT NULL,
                operator_id INTEGER NOT NULL,
                operator_role TEXT NOT NULL
                    CHECK(operator_role IN ('registrar', 'supervisor', 'reviewer')),
                action_type TEXT NOT NULL
                    CHECK(action_type IN ('create', 'register', 'correct', 'process', 'review', 'archive', 'exception', 'return')),
                action_name TEXT NOT NULL,
                prev_status TEXT,
                new_status TEXT,
                evidence TEXT,
                exception_reason TEXT,
                remark TEXT,
                operation_order INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (manuscript_id) REFERENCES manuscripts(id) ON DELETE CASCADE,
                FOREIGN KEY (operator_id) REFERENCES users(id)
            )
            """
        )

        await db.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_manuscripts_status ON manuscripts(status)
            """
        )
        await db.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_manuscripts_handler ON manuscripts(current_handler_role)
            """
        )
        await db.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_operations_manuscript ON operations(manuscript_id)
            """
        )
        await db.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_operations_order ON operations(manuscript_id, operation_order)
            """
        )

        await _seed_demo_data(db)


async def _seed_demo_data(db: aiosqlite.Connection) -> None:
    from passlib.context import CryptContext

    pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")

    demo_users = [
        {
            "username": "registrar01",
            "password": "registrar@123",
            "role": "registrar",
            "real_name": "李采编",
            "department": "采编部-助理组",
        },
        {
            "username": "supervisor01",
            "password": "supervisor@123",
            "role": "supervisor",
            "real_name": "王编辑",
            "department": "新闻部-责编组",
        },
        {
            "username": "reviewer01",
            "password": "reviewer@123",
            "role": "reviewer",
            "real_name": "赵总编",
            "department": "总编室",
        },
    ]

    user_ids = {}
    for u in demo_users:
        cursor = await db.execute(
            "SELECT id FROM users WHERE username = ?", (u["username"],)
        )
        row = await cursor.fetchone()
        if row:
            user_ids[u["username"]] = row["id"]
            continue

        cur = await db.execute(
            """
            INSERT INTO users (username, password_hash, role, real_name, department)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                u["username"],
                pwd_ctx.hash(u["password"]),
                u["role"],
                u["real_name"],
                u["department"],
            ),
        )
        user_ids[u["username"]] = cur.lastrowid

    await _seed_demo_manuscripts(db, user_ids)
    await _seed_demo_operations(db, user_ids)


async def _seed_demo_manuscripts(db: aiosqlite.Connection, user_ids: dict) -> None:
    from datetime import datetime, timedelta, timezone

    now = datetime.now(timezone.utc)

    demo_manuscripts = [
        {
            "no": "MS202606001",
            "title": "关于城市交通绿色发展的专题报道",
            "author": "陈明",
            "category": "社会新闻",
            "words": 3200,
            "days_ago": 5,
            "deadline_days": 3,
            "status": "pending_review",
            "handler": "registrar",
            "version": 1,
            "created_by": "registrar01",
        },
        {
            "no": "MS202606002",
            "title": "科技创新推动产业升级调研报告",
            "author": "刘华",
            "category": "财经新闻",
            "words": 5600,
            "days_ago": 10,
            "deadline_days": 7,
            "status": "pending_review",
            "handler": "supervisor",
            "version": 2,
            "created_by": "registrar01",
        },
        {
            "no": "MS202606003",
            "title": "文化遗产保护与旅游开发深度观察",
            "author": "杨丽",
            "category": "文化新闻",
            "words": 4100,
            "days_ago": 15,
            "deadline_days": 10,
            "status": "review_passed",
            "handler": "reviewer",
            "version": 3,
            "created_by": "registrar01",
        },
        {
            "no": "MS202606004",
            "title": "基层社区治理新模式探索",
            "author": "周涛",
            "category": "时政新闻",
            "words": 2800,
            "days_ago": 20,
            "deadline_days": 5,
            "status": "returned_for_correction",
            "handler": "registrar",
            "version": 2,
            "created_by": "registrar01",
        },
        {
            "no": "MS202606005",
            "title": "乡村振兴战略实施成效追踪",
            "author": "吴芳",
            "category": "三农新闻",
            "words": 6500,
            "days_ago": 2,
            "deadline_days": 15,
            "status": "pending_review",
            "handler": "registrar",
            "version": 1,
            "created_by": "registrar01",
        },
        {
            "no": "MS202606006",
            "title": "【逾期待复核】环保督查回头看专项报道",
            "author": "郑浩",
            "category": "深度调查",
            "words": 7200,
            "days_ago": 25,
            "deadline_days": 10,
            "status": "review_passed",
            "handler": "reviewer",
            "version": 4,
            "created_by": "registrar01",
            "has_full_ops": True,
        },
        {
            "no": "MS202606007",
            "title": "【逾期待审核】教育改革试点三年成效评估",
            "author": "孙娜",
            "category": "教育新闻",
            "words": 4800,
            "days_ago": 30,
            "deadline_days": 7,
            "status": "pending_review",
            "handler": "supervisor",
            "version": 3,
            "created_by": "registrar01",
            "has_full_ops": True,
        },
        {
            "no": "MS202606008",
            "title": "【已逾期归档】医疗保障体系建设调研",
            "author": "黄伟",
            "category": "民生新闻",
            "words": 5300,
            "days_ago": 35,
            "deadline_days": 5,
            "status": "synced",
            "handler": None,
            "version": 5,
            "created_by": "registrar01",
            "has_full_ops": True,
        },
    ]

    for m in demo_manuscripts:
        cursor = await db.execute(
            "SELECT id FROM manuscripts WHERE manuscript_no = ?", (m["no"],)
        )
        if await cursor.fetchone():
            continue

        sub_dt = now - timedelta(days=m["days_ago"])
        sub_date = sub_dt.strftime("%Y-%m-%d %H:%M:%S")
        deadline_dt = sub_dt + timedelta(days=m["deadline_days"])
        deadline = deadline_dt.strftime("%Y-%m-%d %H:%M:%S")
        is_overdue = 1 if now > deadline_dt else 0

        await db.execute(
            """
            INSERT INTO manuscripts (
                manuscript_no, title, author, category, word_count,
                submission_date, deadline, status, current_handler_role,
                version, is_overdue, evidence_count, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                m["no"],
                m["title"],
                m["author"],
                m["category"],
                m["words"],
                sub_date,
                deadline,
                m["status"],
                m.get("handler"),
                m["version"],
                is_overdue,
                0,
                user_ids[m["created_by"]],
            ),
        )


async def _seed_demo_operations(db: aiosqlite.Connection, user_ids: dict) -> None:
    """
    为演示稿件生成完整的操作痕迹链，展示补正、办理、复核全流程留痕。
    包含正常流程和逾期特批两种典型场景。
    """
    from datetime import datetime, timedelta, timezone

    now = datetime.now(timezone.utc)

    cursor = await db.execute(
        "SELECT id, manuscript_no, status, version, is_overdue, submission_date, deadline "
        "FROM manuscripts ORDER BY id"
    )
    rows = await cursor.fetchall()

    for ms in rows:
        ms_id = ms["id"]
        ms_no = ms["manuscript_no"]
        is_overdue = ms["is_overdue"] == 1
        submission = datetime.strptime(ms["submission_date"], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)

        op_cursor = await db.execute(
            "SELECT COUNT(*) as cnt FROM operations WHERE manuscript_id = ?",
            (ms_id,),
        )
        if (await op_cursor.fetchone())["cnt"] > 0:
            continue

        ops = []
        order = 0

        order += 1
        create_action_name = "创建登记（逾期登记）" if is_overdue else "创建登记"
        create_exc_reason = (
            "因重大选题补充采访及审批流程耗时，经部门主任同意逾期提交登记"
            if is_overdue
            else None
        )
        ops.append({
            "manuscript_id": ms_id,
            "operator_id": user_ids["registrar01"],
            "operator_role": "registrar",
            "action_type": "create",
            "action_name": create_action_name,
            "prev_status": None,
            "new_status": "pending_review",
            "evidence": f"稿件《{ms_no}》基础信息录入，采编助理完成初始登记",
            "exception_reason": create_exc_reason,
            "remark": "月底集中处理批次",
            "operation_order": order,
            "created_at": submission.strftime("%Y-%m-%d %H:%M:%S"),
        })

        if ms["version"] >= 2:
            order += 1
            created_at = (submission + timedelta(hours=2)).strftime("%Y-%m-%d %H:%M:%S")
            ops.append({
                "manuscript_id": ms_id,
                "operator_id": user_ids["registrar01"],
                "operator_role": "registrar",
                "action_type": "correct",
                "action_name": "补正材料",
                "prev_status": "pending_review",
                "new_status": "pending_review",
                "evidence": "补充了作者身份证明、采访录音文字稿、3张现场照片",
                "exception_reason": None,
                "remark": "首次补正，补齐证明材料",
                "operation_order": order,
                "created_at": created_at,
            })

        if ms["status"] in ["pending_review", "review_passed", "synced", "returned_for_correction"] and ms["version"] >= 2:
            order += 1
            process_time = submission + timedelta(days=1, hours=4)
            passed = ms["status"] != "returned_for_correction" or ms["version"] >= 3
            if passed:
                prev = "pending_review"
                new = "review_passed"
                action = "process"
                name = "审核办理通过"
                if is_overdue:
                    name = "审核办理通过（逾期特批）"
                exc = "因采访对象临时无法配合导致延期，经部门主任确认同意逾期通过" if is_overdue else None
            else:
                prev = "pending_review"
                new = "returned_for_correction"
                action = "return"
                name = "退回补正"
                exc = "事实数据来源未标注，需补充3处引用出处"

            ops.append({
                "manuscript_id": ms_id,
                "operator_id": user_ids["supervisor01"],
                "operator_role": "supervisor",
                "action_type": action,
                "action_name": name,
                "prev_status": prev,
                "new_status": new,
                "evidence": "责任编辑已完成全文审读，事实核查无误，符合栏目定位",
                "exception_reason": exc,
                "remark": "月底审核批次" if passed else "需补充来源标注",
                "operation_order": order,
                "created_at": process_time.strftime("%Y-%m-%d %H:%M:%S"),
            })

        if ms["status"] == "returned_for_correction" and ms["version"] >= 2:
            order += 1
            correct_time = submission + timedelta(days=2, hours=6)
            ops.append({
                "manuscript_id": ms_id,
                "operator_id": user_ids["registrar01"],
                "operator_role": "registrar",
                "action_type": "correct",
                "action_name": "二次补正",
                "prev_status": "returned_for_correction",
                "new_status": "returned_for_correction",
                "evidence": "已补充全部3处事实数据的原始来源链接和文件",
                "exception_reason": None,
                "remark": "响应审核退回意见",
                "operation_order": order,
                "created_at": correct_time.strftime("%Y-%m-%d %H:%M:%S"),
            })

        if ms["status"] in ["review_passed", "synced"] and ms["version"] >= 3:
            order += 1
            review_time = submission + timedelta(days=3, hours=8)
            if ms["status"] == "synced":
                action = "archive"
                name = "复核归档完成"
                if is_overdue:
                    name = "复核归档完成（逾期特批）"
                exc = "因排版调整及重大主题补充采访，经总编办公会集体讨论同意逾期归档" if is_overdue else None
                new_status = "synced"
            else:
                action = "review"
                name = "复核中"
                exc = None
                new_status = "review_passed"

            ops.append({
                "manuscript_id": ms_id,
                "operator_id": user_ids["reviewer01"],
                "operator_role": "reviewer",
                "action_type": action,
                "action_name": name,
                "prev_status": "review_passed",
                "new_status": new_status,
                "evidence": "总编室复核通过，定稿，可安排刊发",
                "exception_reason": exc,
                "remark": "月底集中复核归档批次" if ms["status"] == "synced" else "待最终签发",
                "operation_order": order,
                "created_at": review_time.strftime("%Y-%m-%d %H:%M:%S"),
            })

        for op in ops:
            await db.execute(
                """
                INSERT INTO operations (
                    manuscript_id, operator_id, operator_role, action_type,
                    action_name, prev_status, new_status, evidence,
                    exception_reason, remark, operation_order, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    op["manuscript_id"],
                    op["operator_id"],
                    op["operator_role"],
                    op["action_type"],
                    op["action_name"],
                    op["prev_status"],
                    op["new_status"],
                    op["evidence"],
                    op["exception_reason"],
                    op["remark"],
                    op["operation_order"],
                    op["created_at"],
                ),
            )

        await db.execute(
            "UPDATE manuscripts SET evidence_count = ? WHERE id = ?",
            (order, ms_id),
        )
