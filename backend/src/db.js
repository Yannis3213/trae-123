import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, '..', 'data', 'followup.db');

export function getDb() {
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}

export function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      token TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS followup_orders (
      id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      loan_no TEXT NOT NULL,
      loan_amount REAL NOT NULL,
      followup_type TEXT NOT NULL,
      status TEXT NOT NULL,
      current_handler TEXT NOT NULL,
      current_role TEXT NOT NULL,
      deadline TEXT NOT NULL,
      responsible_person TEXT NOT NULL,
      description TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      uploaded_by TEXT NOT NULL,
      uploaded_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES followup_orders(id)
    );

    CREATE TABLE IF NOT EXISTS processing_records (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      action TEXT NOT NULL,
      handler TEXT NOT NULL,
      handler_role TEXT NOT NULL,
      opinion TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES followup_orders(id)
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      note TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES followup_orders(id)
    );

    CREATE TABLE IF NOT EXISTS exception_reasons (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      type TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES followup_orders(id)
    );

    CREATE INDEX IF NOT EXISTS idx_orders_status ON followup_orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_handler ON followup_orders(current_handler);
    CREATE INDEX IF NOT EXISTS idx_orders_deadline ON followup_orders(deadline);
    CREATE INDEX IF NOT EXISTS idx_records_order ON processing_records(order_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_order ON attachments(order_id);
    CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_notes(order_id);
    CREATE INDEX IF NOT EXISTS idx_exception_order ON exception_reasons(order_id);
  `);
}
