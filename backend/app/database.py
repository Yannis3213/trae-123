import sqlite3
import os
from contextlib import contextmanager
from typing import Optional

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "pharmacy.db")


def get_db_path() -> str:
    return DB_PATH


@contextmanager
def get_connection():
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


def init_db() -> None:
    with get_connection() as conn:
        cursor = conn.cursor()

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                real_name TEXT NOT NULL,
                role TEXT NOT NULL,
                store_id INTEGER,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS stores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                address TEXT,
                region TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS prescription_orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_no TEXT UNIQUE NOT NULL,
                patient_name TEXT NOT NULL,
                patient_id_card TEXT,
                patient_phone TEXT,
                store_id INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending_assign',
                diagnosis TEXT,
                prescribing_doctor TEXT,
                prescribing_hospital TEXT,
                prescribing_date DATE,
                total_amount REAL DEFAULT 0,
                is_overdue INTEGER DEFAULT 0,
                is_missing_evidence INTEGER DEFAULT 0,
                has_status_conflict INTEGER DEFAULT 0,
                correction_requested INTEGER DEFAULT 0,
                pickup_completed INTEGER DEFAULT 0,
                current_handler_id INTEGER,
                registrar_id INTEGER,
                auditor_id INTEGER,
                reviewer_id INTEGER,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (store_id) REFERENCES stores(id),
                FOREIGN KEY (current_handler_id) REFERENCES users(id),
                FOREIGN KEY (registrar_id) REFERENCES users(id),
                FOREIGN KEY (auditor_id) REFERENCES users(id),
                FOREIGN KEY (reviewer_id) REFERENCES users(id)
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS prescription_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL,
                drug_name TEXT NOT NULL,
                specification TEXT,
                dosage TEXT,
                frequency TEXT,
                quantity INTEGER NOT NULL,
                unit_price REAL NOT NULL,
                is_picked INTEGER DEFAULT 0,
                picked_at TIMESTAMP,
                picked_by INTEGER,
                FOREIGN KEY (order_id) REFERENCES prescription_orders(id) ON DELETE CASCADE,
                FOREIGN KEY (picked_by) REFERENCES users(id)
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS prescription_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL,
                record_type TEXT NOT NULL,
                source TEXT NOT NULL,
                content TEXT NOT NULL,
                submitted_by INTEGER NOT NULL,
                submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                is_supplementary INTEGER DEFAULT 0,
                evidence_url TEXT,
                FOREIGN KEY (order_id) REFERENCES prescription_orders(id) ON DELETE CASCADE,
                FOREIGN KEY (submitted_by) REFERENCES users(id)
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS audit_trails (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL,
                action TEXT NOT NULL,
                from_status TEXT,
                to_status TEXT,
                operator_id INTEGER NOT NULL,
                operator_name TEXT NOT NULL,
                remark TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (order_id) REFERENCES prescription_orders(id) ON DELETE CASCADE,
                FOREIGN KEY (operator_id) REFERENCES users(id)
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS correction_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL,
                requested_by INTEGER NOT NULL,
                request_type TEXT NOT NULL,
                description TEXT NOT NULL,
                is_resolved INTEGER DEFAULT 0,
                resolved_at TIMESTAMP,
                resolved_by INTEGER,
                resolution TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (order_id) REFERENCES prescription_orders(id) ON DELETE CASCADE,
                FOREIGN KEY (requested_by) REFERENCES users(id),
                FOREIGN KEY (resolved_by) REFERENCES users(id)
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS customer_pickups (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL UNIQUE,
                customer_name TEXT NOT NULL,
                id_card TEXT,
                phone TEXT,
                picked_at TIMESTAMP,
                picked_by INTEGER NOT NULL,
                signature_url TEXT,
                is_returned INTEGER DEFAULT 0,
                return_reason TEXT,
                returned_at TIMESTAMP,
                verified_by_phone INTEGER DEFAULT 0,
                verified_by_id_card INTEGER DEFAULT 0,
                handed_over INTEGER DEFAULT 0,
                FOREIGN KEY (order_id) REFERENCES prescription_orders(id) ON DELETE CASCADE,
                FOREIGN KEY (picked_by) REFERENCES users(id)
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS follow_up_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL,
                contacted_by INTEGER NOT NULL,
                contact_method TEXT NOT NULL,
                contact_result TEXT NOT NULL,
                remark TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (order_id) REFERENCES prescription_orders(id) ON DELETE CASCADE,
                FOREIGN KEY (contacted_by) REFERENCES users(id)
            )
        """)

        cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_orders_status ON prescription_orders(status)
        """)
        cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_orders_store ON prescription_orders(store_id)
        """)
        cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_records_order ON prescription_records(order_id)
        """)
        cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_trails(order_id)
        """)


if __name__ == "__main__":
    init_db()
    print("Database initialized successfully.")
