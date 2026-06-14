import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.join(__dirname, '..', 'data', 'budget.db');

export function getDb() {
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}

export function initDatabase() {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('requester', 'accountant', 'manager')),
      department TEXT
    );

    CREATE TABLE IF NOT EXISTS budget_adjustments (
      id TEXT PRIMARY KEY,
      batch_no TEXT,
      source TEXT DEFAULT 'online',
      doc_no TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      department TEXT NOT NULL,
      requester_id TEXT NOT NULL,
      current_handler_id TEXT,
      responsible_person TEXT,
      priority TEXT DEFAULT 'normal' CHECK(priority IN ('low', 'normal', 'high', 'urgent')),
      deadline TEXT,
      original_budget REAL NOT NULL DEFAULT 0,
      adjust_amount REAL NOT NULL,
      adjust_reason TEXT,
      status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN (
        'draft', 'submitted', 'returned', 'resubmitted',
        'dept_confirmed', 'approved', 'rejected', 'effective'
      )),
      version INTEGER NOT NULL DEFAULT 1,
      return_reason TEXT,
      process_result TEXT,
      audit_remark TEXT,
      exception_tags TEXT DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (requester_id) REFERENCES users(id),
      FOREIGN KEY (current_handler_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      adjustment_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      file_type TEXT,
      file_size INTEGER,
      uploader_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (adjustment_id) REFERENCES budget_adjustments(id) ON DELETE CASCADE,
      FOREIGN KEY (uploader_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS processing_records (
      id TEXT PRIMARY KEY,
      adjustment_id TEXT NOT NULL,
      operator_id TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      action TEXT NOT NULL,
      comment TEXT,
      version INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (adjustment_id) REFERENCES budget_adjustments(id) ON DELETE CASCADE,
      FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_remarks (
      id TEXT PRIMARY KEY,
      adjustment_id TEXT NOT NULL,
      operator_id TEXT NOT NULL,
      remark TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (adjustment_id) REFERENCES budget_adjustments(id) ON DELETE CASCADE,
      FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id TEXT PRIMARY KEY,
      batch_no TEXT UNIQUE NOT NULL,
      source TEXT NOT NULL,
      imported_by TEXT NOT NULL,
      total_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      diff_summary TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (imported_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS batch_results (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      adjustment_id TEXT,
      success INTEGER NOT NULL DEFAULT 0,
      error_code TEXT,
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (batch_id) REFERENCES import_batches(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_ba_status ON budget_adjustments(status);
    CREATE INDEX IF NOT EXISTS idx_ba_handler ON budget_adjustments(current_handler_id);
    CREATE INDEX IF NOT EXISTS idx_ba_requester ON budget_adjustments(requester_id);
    CREATE INDEX IF NOT EXISTS idx_ba_deadline ON budget_adjustments(deadline);
    CREATE INDEX IF NOT EXISTS idx_pr_adjustment ON processing_records(adjustment_id);
    CREATE INDEX IF NOT EXISTS idx_ar_adjustment ON audit_remarks(adjustment_id);
    CREATE INDEX IF NOT EXISTS idx_att_adjustment ON attachments(adjustment_id);
  `);

  return db;
}
