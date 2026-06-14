import Database from 'better-sqlite3'
import { mkdirSync } from 'fs'
import { dirname } from 'path'

const DB_PATH = process.env.DB_PATH || './data/central_kitchen.db'

let db: Database.Database

export function getDb(): Database.Database {
  if (!db) {
    mkdirSync(dirname(DB_PATH), { recursive: true })
    db = new Database(DB_PATH)
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')
    initSchema(db)
  }
  return db
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('production_clerk', 'qc_supervisor', 'production_manager')),
      display_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sample_records (
      id TEXT PRIMARY KEY,
      batch_no TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual',
      status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'pending_review', 'archived')),
      version INTEGER NOT NULL DEFAULT 1,
      current_step TEXT NOT NULL DEFAULT 'food_sample' CHECK(current_step IN ('food_sample', 'temperature', 'anomaly')),
      assigned_to TEXT,
      assigned_role TEXT CHECK(assigned_role IN ('production_clerk', 'qc_supervisor', 'production_manager')),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS food_samples (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL UNIQUE,
      sample_name TEXT NOT NULL DEFAULT '',
      sample_amount TEXT NOT NULL DEFAULT '',
      sample_time TEXT NOT NULL DEFAULT '',
      sample_method TEXT NOT NULL DEFAULT '',
      keeper TEXT NOT NULL DEFAULT '',
      storage_location TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS temperature_records (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL UNIQUE,
      temp_value REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT '°C',
      recorded_at TEXT NOT NULL DEFAULT '',
      recorder TEXT NOT NULL DEFAULT '',
      equipment TEXT NOT NULL DEFAULT '',
      is_normal INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS anomaly_disposals (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL UNIQUE,
      has_anomaly INTEGER NOT NULL DEFAULT 0,
      anomaly_type TEXT NOT NULL DEFAULT '',
      anomaly_desc TEXT NOT NULL DEFAULT '',
      disposal_method TEXT NOT NULL DEFAULT '',
      disposal_result TEXT NOT NULL DEFAULT '',
      handler TEXT NOT NULL DEFAULT '',
      handled_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS process_logs (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      operator_id TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      remark TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE,
      FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL,
      note TEXT NOT NULL,
      author_id TEXT NOT NULL,
      author_role TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE,
      FOREIGN KEY (author_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS batch_imports (
      id TEXT PRIMARY KEY,
      batch_no TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'offline_ledger',
      total_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      imported_by TEXT NOT NULL,
      imported_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (imported_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS batch_import_details (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      row_index INTEGER NOT NULL,
      raw_data TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('success', 'failed', 'pending')),
      error_message TEXT,
      record_id TEXT,
      FOREIGN KEY (batch_id) REFERENCES batch_imports(id) ON DELETE CASCADE,
      FOREIGN KEY (record_id) REFERENCES sample_records(id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_records_status ON sample_records(status);
    CREATE INDEX IF NOT EXISTS idx_records_batch ON sample_records(batch_no);
    CREATE INDEX IF NOT EXISTS idx_records_created_by ON sample_records(created_by);
    CREATE INDEX IF NOT EXISTS idx_records_assigned ON sample_records(assigned_to);
    CREATE INDEX IF NOT EXISTS idx_process_logs_record ON process_logs(record_id);
    CREATE INDEX IF NOT EXISTS idx_audit_notes_record ON audit_notes(record_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  `)
}

export function closeDb() {
  if (db) {
    db.close()
    db = undefined as any
  }
}
