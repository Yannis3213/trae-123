import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    const dataDir = path.join(__dirname, '..', 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbPath = path.join(dataDir, 'hr_change.db');
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema(db);
  }
  return db;
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS change_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_no TEXT UNIQUE NOT NULL,
      employee_id TEXT NOT NULL,
      employee_name TEXT NOT NULL,
      employee_department TEXT NOT NULL,
      current_position TEXT NOT NULL,
      current_salary REAL NOT NULL,
      change_type TEXT NOT NULL,
      target_department TEXT,
      target_position TEXT,
      target_salary REAL,
      effective_date TEXT NOT NULL,
      budget_impact REAL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'draft',
      assignee_role TEXT,
      urgency TEXT DEFAULT 'normal',
      due_date TEXT,
      is_overdue INTEGER DEFAULT 0,
      is_near_due INTEGER DEFAULT 0,
      created_by TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      version INTEGER DEFAULT 1,
      last_locked_by TEXT,
      last_locked_at TEXT
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT,
      file_size INTEGER DEFAULT 0,
      uploaded_by TEXT NOT NULL,
      uploaded_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (request_id) REFERENCES change_requests(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS process_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      operator TEXT NOT NULL,
      evidence TEXT,
      comment TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (request_id) REFERENCES change_requests(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL,
      note_type TEXT NOT NULL,
      content TEXT NOT NULL,
      operator TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (request_id) REFERENCES change_requests(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exception_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL,
      exception_type TEXT NOT NULL,
      exception_reason TEXT NOT NULL,
      resolution TEXT,
      status TEXT DEFAULT 'open',
      operator TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      resolved_at TEXT,
      FOREIGN KEY (request_id) REFERENCES change_requests(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_change_requests_status ON change_requests(status);
    CREATE INDEX IF NOT EXISTS idx_change_requests_created_by ON change_requests(created_by);
    CREATE INDEX IF NOT EXISTS idx_change_requests_assignee_role ON change_requests(assignee_role);
    CREATE INDEX IF NOT EXISTS idx_process_records_request_id ON process_records(request_id);
    CREATE INDEX IF NOT EXISTS idx_audit_notes_request_id ON audit_notes(request_id);
    CREATE INDEX IF NOT EXISTS idx_exception_records_request_id ON exception_records(request_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_request_id ON attachments(request_id);
  `);
}
