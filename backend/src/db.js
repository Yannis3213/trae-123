const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'freight.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function init() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS freight_settlements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      settlement_no TEXT UNIQUE NOT NULL,
      carrier TEXT NOT NULL,
      vehicle_no TEXT NOT NULL,
      driver TEXT NOT NULL,
      total_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending_audit',
      evidence TEXT DEFAULT '',
      exception_reason TEXT DEFAULT '',
      version INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS reconciliations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reconciliation_no TEXT UNIQUE NOT NULL,
      settlement_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_audit',
      evidence TEXT DEFAULT '',
      exception_reason TEXT DEFAULT '',
      version INTEGER NOT NULL DEFAULT 1,
      confirmed_by INTEGER,
      confirmed_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (settlement_id) REFERENCES freight_settlements(id),
      FOREIGN KEY (confirmed_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS payment_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_no TEXT UNIQUE NOT NULL,
      settlement_id INTEGER NOT NULL,
      reconciliation_id INTEGER,
      status TEXT NOT NULL DEFAULT 'pending_audit',
      evidence TEXT DEFAULT '',
      exception_reason TEXT DEFAULT '',
      version INTEGER NOT NULL DEFAULT 1,
      applied_by INTEGER,
      applied_at DATETIME,
      archived_by INTEGER,
      archived_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (settlement_id) REFERENCES freight_settlements(id),
      FOREIGN KEY (reconciliation_id) REFERENCES reconciliations(id),
      FOREIGN KEY (applied_by) REFERENCES users(id),
      FOREIGN KEY (archived_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS operation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      settlement_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      operator_id INTEGER NOT NULL,
      operator_name TEXT NOT NULL,
      detail TEXT NOT NULL,
      old_status TEXT,
      new_status TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (settlement_id) REFERENCES freight_settlements(id),
      FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS import_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      filename TEXT NOT NULL,
      total_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'processing',
      imported_by INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (imported_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS import_errors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      import_record_id INTEGER NOT NULL,
      row_no INTEGER NOT NULL,
      settlement_no TEXT,
      error_type TEXT NOT NULL,
      error_message TEXT NOT NULL,
      raw_data TEXT,
      is_retried INTEGER DEFAULT 0,
      retry_of INTEGER,
      retry_operator_id INTEGER,
      retry_operator_name TEXT,
      retry_result TEXT,
      retry_note TEXT,
      retried_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (import_record_id) REFERENCES import_records(id),
      FOREIGN KEY (retry_of) REFERENCES import_errors(id),
      FOREIGN KEY (retry_operator_id) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_settlement_status ON freight_settlements(status);
    CREATE INDEX IF NOT EXISTS idx_settlement_no ON freight_settlements(settlement_no);
    CREATE INDEX IF NOT EXISTS idx_reconciliation_status ON reconciliations(status);
    CREATE INDEX IF NOT EXISTS idx_payment_status ON payment_applications(status);
    CREATE INDEX IF NOT EXISTS idx_logs_settlement ON operation_logs(settlement_id);
    CREATE INDEX IF NOT EXISTS idx_import_errors_record ON import_errors(import_record_id);
  `);
}

module.exports = { db, init };
