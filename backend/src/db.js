const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'data', 'admin-logistics.db');
let db = null;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

function initDatabase() {
  const d = getDb();
  d.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL,
      display_name TEXT NOT NULL,
      department TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS office_supplies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      unit TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      min_stock INTEGER NOT NULL DEFAULT 0,
      spec TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS supply_requests (
      id TEXT PRIMARY KEY,
      request_no TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      applicant_id TEXT NOT NULL,
      applicant_name TEXT NOT NULL,
      department TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT '待审核',
      current_handler TEXT,
      current_handler_role TEXT,
      apply_date TEXT NOT NULL,
      deadline TEXT NOT NULL,
      urgent INTEGER NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      purpose TEXT,
      materials TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      approver_id TEXT,
      approver_name TEXT,
      approve_time TEXT,
      approve_remark TEXT,
      stock_operator_id TEXT,
      stock_operator_name TEXT,
      stock_sync_time TEXT,
      stock_evidence TEXT,
      exception_reason TEXT,
      exception_type TEXT,
      has_exception INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      archived INTEGER NOT NULL DEFAULT 0,
      archived_by TEXT,
      archived_at TEXT,
      FOREIGN KEY (applicant_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS request_items (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      supply_id TEXT NOT NULL,
      supply_name TEXT NOT NULL,
      category TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL DEFAULT 0,
      subtotal REAL NOT NULL DEFAULT 0,
      stock_deducted INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (request_id) REFERENCES supply_requests(id) ON DELETE CASCADE,
      FOREIGN KEY (supply_id) REFERENCES office_supplies(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT,
      file_size INTEGER,
      uploaded_by TEXT,
      uploaded_at TEXT DEFAULT CURRENT_TIMESTAMP,
      evidence_type TEXT,
      FOREIGN KEY (request_id) REFERENCES supply_requests(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS processing_records (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      operator_id TEXT NOT NULL,
      operator_name TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      remark TEXT,
      evidence_provided TEXT,
      exception_detected TEXT,
      version_before INTEGER,
      version_after INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (request_id) REFERENCES supply_requests(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (request_id) REFERENCES supply_requests(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_requests_status ON supply_requests(status);
    CREATE INDEX IF NOT EXISTS idx_requests_handler ON supply_requests(current_handler);
    CREATE INDEX IF NOT EXISTS idx_requests_deadline ON supply_requests(deadline);
    CREATE INDEX IF NOT EXISTS idx_requests_urgent ON supply_requests(urgent);
    CREATE INDEX IF NOT EXISTS idx_records_request ON processing_records(request_id);
    CREATE INDEX IF NOT EXISTS idx_items_request ON request_items(request_id);
    CREATE INDEX IF NOT EXISTS idx_items_supply ON request_items(supply_id);
    CREATE INDEX IF NOT EXISTS idx_attach_request ON attachments(request_id);
  `);
  return d;
}

module.exports = { getDb, initDatabase, DB_PATH };
