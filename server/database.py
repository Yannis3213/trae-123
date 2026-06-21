import aiosqlite
from contextlib import asynccontextmanager
from typing import AsyncGenerator

DATABASE_URL = "tcm_transfer.db"


async def init_db():
    async with aiosqlite.connect(DATABASE_URL) as db:
        await db.execute("PRAGMA foreign_keys = ON")

        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('registrar', 'auditor', 'reviewer')),
                name TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )

        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS consultation_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                consultation_no TEXT UNIQUE NOT NULL,
                patient_name TEXT NOT NULL,
                patient_gender TEXT NOT NULL,
                patient_age INTEGER NOT NULL,
                patient_phone TEXT NOT NULL,
                visit_date DATE NOT NULL,
                department TEXT NOT NULL,
                doctor_name TEXT NOT NULL,
                diagnosis TEXT NOT NULL,
                symptoms TEXT,
                tongue TEXT,
                pulse TEXT,
                has_abnormal BOOLEAN DEFAULT 0,
                abnormal_reason TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )

        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS prescriptions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                consultation_id INTEGER NOT NULL,
                prescription_no TEXT UNIQUE NOT NULL,
                patient_name TEXT NOT NULL,
                patient_gender TEXT NOT NULL,
                patient_age INTEGER NOT NULL,
                doctor_name TEXT NOT NULL,
                prescription_date DATE NOT NULL,
                diagnosis TEXT NOT NULL,
                herbs TEXT NOT NULL,
                dosage TEXT NOT NULL,
                frequency TEXT NOT NULL,
                notes TEXT,
                has_abnormal BOOLEAN DEFAULT 0,
                abnormal_reason TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (consultation_id) REFERENCES consultation_records(id)
            )
            """
        )

        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS transfer_orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                transfer_no TEXT UNIQUE NOT NULL,
                prescription_id INTEGER NOT NULL,
                consultation_id INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT '待接单' CHECK(status IN ('待接单', '已接单', '验收通过')),
                current_handler_role TEXT NOT NULL CHECK(current_handler_role IN ('registrar', 'auditor', 'reviewer')),
                current_handler_id INTEGER,
                version INTEGER DEFAULT 1,
                abnormal_type TEXT,
                abnormal_reason TEXT,
                evidence TEXT,
                supplement_content TEXT,
                original_value TEXT,
                is_overdue BOOLEAN DEFAULT 0,
                is_returned BOOLEAN DEFAULT 0,
                returned_reason TEXT,
                created_by INTEGER NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (prescription_id) REFERENCES prescriptions(id),
                FOREIGN KEY (consultation_id) REFERENCES consultation_records(id),
                FOREIGN KEY (current_handler_id) REFERENCES users(id),
                FOREIGN KEY (created_by) REFERENCES users(id)
            )
            """
        )

        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS transfer_versions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                transfer_order_id INTEGER NOT NULL,
                version INTEGER NOT NULL,
                status TEXT NOT NULL,
                handler_role TEXT NOT NULL,
                handler_id INTEGER NOT NULL,
                operation TEXT NOT NULL,
                remark TEXT,
                abnormal_reason TEXT,
                evidence TEXT,
                supplement_content TEXT,
                original_value TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (transfer_order_id) REFERENCES transfer_orders(id),
                FOREIGN KEY (handler_id) REFERENCES users(id)
            )
            """
        )

        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_trails (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                transfer_order_id INTEGER NOT NULL,
                operation_type TEXT NOT NULL,
                operator_id INTEGER NOT NULL,
                operator_role TEXT NOT NULL,
                old_status TEXT,
                new_status TEXT,
                remark TEXT,
                ip_address TEXT,
                user_agent TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (transfer_order_id) REFERENCES transfer_orders(id),
                FOREIGN KEY (operator_id) REFERENCES users(id)
            )
            """
        )

        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS abnormal_ledger (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                abnormal_no TEXT UNIQUE NOT NULL,
                consultation_id INTEGER,
                prescription_id INTEGER,
                transfer_order_id INTEGER,
                abnormal_type TEXT NOT NULL,
                abnormal_reason TEXT NOT NULL,
                evidence TEXT,
                status TEXT NOT NULL DEFAULT '待接单' CHECK(status IN ('待接单', '已接单', '验收通过')),
                created_by INTEGER NOT NULL,
                handled_by INTEGER,
                handled_at TIMESTAMP,
                audit_remark TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (consultation_id) REFERENCES consultation_records(id),
                FOREIGN KEY (prescription_id) REFERENCES prescriptions(id),
                FOREIGN KEY (transfer_order_id) REFERENCES transfer_orders(id),
                FOREIGN KEY (created_by) REFERENCES users(id),
                FOREIGN KEY (handled_by) REFERENCES users(id)
            )
            """
        )

        await db.commit()


async def get_db() -> AsyncGenerator[aiosqlite.Connection, None]:
    async with aiosqlite.connect(DATABASE_URL) as db:
        await db.execute("PRAGMA foreign_keys = ON")
        db.row_factory = aiosqlite.Row
        yield db


@asynccontextmanager
async def get_db_context():
    async with aiosqlite.connect(DATABASE_URL) as db:
        await db.execute("PRAGMA foreign_keys = ON")
        db.row_factory = aiosqlite.Row
        try:
            yield db
        finally:
            await db.close()
