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
    ]

    for m in demo_manuscripts:
        cursor = await db.execute(
            "SELECT id FROM manuscripts WHERE manuscript_no = ?", (m["no"],)
        )
        if await cursor.fetchone():
            continue

        sub_date = (now - timedelta(days=m["days_ago"])).strftime("%Y-%m-%d %H:%M:%S")
        deadline = (now + timedelta(days=m["deadline_days"])).strftime("%Y-%m-%d %H:%M:%S")
        is_overdue = 1 if (now - timedelta(days=m["days_ago"])) > (now + timedelta(days=m["deadline_days"])) else 0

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
                m["handler"],
                m["version"],
                is_overdue,
                0,
                user_ids[m["created_by"]],
            ),
        )
