import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const dbDir = path.resolve(__dirname, '../data')
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true })
}

const dbPath = path.join(dbDir, 'grid_events.db')

export const db = new Database(dbPath)
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

export function initTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT NOT NULL,
      username TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS grid_events (
      id TEXT PRIMARY KEY,
      event_no TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      location TEXT NOT NULL,
      grid_code TEXT NOT NULL,
      responsible_person TEXT NOT NULL,
      priority TEXT NOT NULL,
      deadline TEXT NOT NULL,
      submitter_id TEXT NOT NULL,
      submitter_name TEXT NOT NULL,
      current_handler_id TEXT NOT NULL,
      current_handler_name TEXT NOT NULL,
      current_handler_role TEXT NOT NULL,
      status TEXT NOT NULL,
      result TEXT DEFAULT '',
      return_reason TEXT DEFAULT '',
      abnormal_tags TEXT DEFAULT '',
      attachments TEXT DEFAULT '',
      audit_remark TEXT DEFAULT '',
      is_overdue INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      action TEXT NOT NULL,
      operator_id TEXT NOT NULL,
      operator_name TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      old_status TEXT DEFAULT '',
      new_status TEXT DEFAULT '',
      remark TEXT DEFAULT '',
      target_handler_id TEXT DEFAULT '',
      target_handler_name TEXT DEFAULT '',
      target_handler_role TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (event_id) REFERENCES grid_events(id)
    );

    CREATE TABLE IF NOT EXISTS batch_operations (
      id TEXT PRIMARY KEY,
      operator_id TEXT NOT NULL,
      operator_name TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      action TEXT NOT NULL,
      total_count INTEGER NOT NULL,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      result_summary TEXT DEFAULT '',
      result_json TEXT DEFAULT '',
      remark TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS batch_fail_details (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      event_no TEXT NOT NULL,
      reason TEXT NOT NULL,
      operator_id TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      action TEXT NOT NULL,
      current_handler_id TEXT DEFAULT '',
      current_handler_role TEXT DEFAULT '',
      event_status TEXT DEFAULT '',
      target_handler_id TEXT DEFAULT '',
      target_handler_name TEXT DEFAULT '',
      target_handler_role TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (batch_id) REFERENCES batch_operations(id)
    );

    CREATE INDEX IF NOT EXISTS idx_grid_events_status ON grid_events(status);
    CREATE INDEX IF NOT EXISTS idx_grid_events_handler ON grid_events(current_handler_id);
    CREATE INDEX IF NOT EXISTS idx_grid_events_role ON grid_events(current_handler_role);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_event ON audit_logs(event_id);
    CREATE INDEX IF NOT EXISTS idx_batch_fail_event ON batch_fail_details(event_id);
    CREATE INDEX IF NOT EXISTS idx_batch_fail_batch ON batch_fail_details(batch_id);
  `)
}

export function getDbPath(): string {
  return dbPath
}
