const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DB_DIR, 'lab-borrow.db');

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('registrar','auditor','reviewer')),
      department TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS borrow_orders (
      id TEXT PRIMARY KEY,
      order_no TEXT UNIQUE NOT NULL,
      applicant TEXT NOT NULL,
      department TEXT NOT NULL,
      instrument_name TEXT NOT NULL,
      instrument_model TEXT,
      serial_no TEXT,
      quantity INTEGER NOT NULL DEFAULT 1,
      purpose TEXT NOT NULL,
      borrow_date TEXT NOT NULL,
      expected_return_date TEXT NOT NULL,
      actual_return_date TEXT,
      status TEXT NOT NULL,
      sub_status TEXT,
      current_handler_role TEXT,
      current_handler_id TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      overdue_reason TEXT,
      is_overdue INTEGER DEFAULT 0,
      warning_level TEXT DEFAULT 'normal' CHECK(warning_level IN ('normal','warning','overdue')),
      overdue_fixed INTEGER DEFAULT 0,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      stage TEXT NOT NULL CHECK(stage IN ('borrow','usage','return','overdue')),
      file_name TEXT NOT NULL,
      file_type TEXT,
      file_url TEXT NOT NULL,
      uploaded_by TEXT NOT NULL,
      uploaded_at TEXT NOT NULL,
      note TEXT,
      FOREIGN KEY (order_id) REFERENCES borrow_orders(id) ON DELETE CASCADE,
      FOREIGN KEY (uploaded_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS processing_records (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      action TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      comment TEXT,
      evidence_stage TEXT CHECK(evidence_stage IN ('borrow','usage','return','overdue')),
      exception_reason TEXT,
      created_at TEXT NOT NULL,
      version_after INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES borrow_orders(id) ON DELETE CASCADE,
      FOREIGN KEY (actor_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      note TEXT NOT NULL,
      tag TEXT,
      exception_reason TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES borrow_orders(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_orders_status ON borrow_orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_handler ON borrow_orders(current_handler_role);
    CREATE INDEX IF NOT EXISTS idx_orders_warning ON borrow_orders(warning_level);
    CREATE INDEX IF NOT EXISTS idx_records_order ON processing_records(order_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_order ON attachments(order_id);
  `);
}

module.exports = { db, initSchema, DB_PATH };
