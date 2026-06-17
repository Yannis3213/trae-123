import initSqlJs from 'sql.js';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
const DB_PATH = join(DATA_DIR, 'scenic.db');

mkdirSync(DATA_DIR, { recursive: true });

const SQL = await initSqlJs();

let db: SqlJsDatabase;

if (existsSync(DB_PATH)) {
  const buffer = readFileSync(DB_PATH);
  db = new SQL.Database(buffer);
} else {
  db = new SQL.Database();
}

db.run('PRAGMA foreign_keys = ON');

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    save();
  }, 500);
}

function save() {
  const data = db.export();
  const buffer = Buffer.from(data);
  writeFileSync(DB_PATH, buffer);
}

class PreparedStatement {
  private stmt: any;

  constructor(private database: SqlJsDatabase, private sql: string) {}

  run(...params: any[]) {
    this.database.run(this.sql, params);
    const info = this.database.exec('SELECT last_insert_rowid() as id');
    const lastInsertRowid = info.length && info[0].values.length ? info[0].values[0][0] : 0;
    const changes = this.database.getRowsModified();
    scheduleSave();
    return { lastInsertRowid, changes };
  }

  get(...params: any[]) {
    const results = this.database.exec(this.sql, params);
    if (!results.length || !results[0].values.length) return undefined;
    const row: any = {};
    results[0].columns.forEach((col, i) => {
      row[col] = results[0].values[0][i];
    });
    return row;
  }

  all(...params: any[]) {
    const results = this.database.exec(this.sql, params);
    if (!results.length) return [];
    return results[0].values.map(row => {
      const obj: any = {};
      results[0].columns.forEach((col, i) => {
        obj[col] = row[i];
      });
      return obj;
    });
  }
}

interface SqlJsDatabase {
  run(sql: string, params?: any[]): void;
  exec(sql: string, params?: any[]): { columns: string[]; values: any[][] }[];
  export(): Uint8Array;
  getRowsModified(): number;
  close(): void;
}

const dbWrapper = {
  prepare(sql: string) {
    return new PreparedStatement(db, sql);
  },

  exec(sql: string) {
    db.exec(sql);
    scheduleSave();
  },

  pragma(pragma: string) {
    return db.exec(`PRAGMA ${pragma}`);
  },

  transaction<T extends (...args: any[]) => any>(fn: T): T {
    const wrapped = (...args: any[]) => {
      db.run('BEGIN TRANSACTION');
      try {
        const result = fn(...args);
        db.run('COMMIT');
        scheduleSave();
        return result;
      } catch (err) {
        db.run('ROLLBACK');
        throw err;
      }
    };
    return wrapped as T;
  },

  close() {
    save();
    db.close();
  },
};

type DbWrapper = typeof dbWrapper;

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('ticket_staff', 'dispatcher', 'manager')),
    display_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_no TEXT NOT NULL UNIQUE,
    tourist_name TEXT NOT NULL,
    tourist_phone TEXT,
    scenic_spot TEXT NOT NULL,
    complaint_type TEXT NOT NULL,
    complaint_content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_verify' CHECK(status IN ('pending_verify', 'verify_failed', 'verify_passed')),
    priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low', 'normal', 'high', 'urgent')),
    assigned_to INTEGER,
    created_by INTEGER NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (assigned_to) REFERENCES users(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    mime_type TEXT NOT NULL,
    uploaded_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
    FOREIGN KEY (uploaded_by) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS processing_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL,
    action_type TEXT NOT NULL CHECK(action_type IN ('create', 'correct', 'process', 'review_pass', 'review_fail', 'return', 'visit')),
    operator_id INTEGER NOT NULL,
    remark TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
    FOREIGN KEY (operator_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS audit_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL,
    author_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
    FOREIGN KEY (author_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS exception_reasons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL,
    reason_type TEXT NOT NULL CHECK(reason_type IN ('missing_evidence', 'overdue', 'return', 'conflict')),
    description TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS import_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    total_rows INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'processing', 'completed', 'failed')),
    operated_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (operated_by) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS import_errors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    import_id INTEGER NOT NULL,
    row_number INTEGER NOT NULL,
    row_data TEXT NOT NULL,
    error_message TEXT NOT NULL,
    retried INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (import_id) REFERENCES import_records(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS import_conflicts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    import_id INTEGER NOT NULL,
    row_number INTEGER NOT NULL,
    complaint_id INTEGER NOT NULL,
    field_name TEXT NOT NULL,
    existing_value TEXT,
    new_value TEXT,
    row_data TEXT NOT NULL,
    resolved INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (import_id) REFERENCES import_records(id) ON DELETE CASCADE,
    FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS import_retries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    import_error_id INTEGER NOT NULL,
    import_id INTEGER NOT NULL,
    corrected_data TEXT NOT NULL,
    success INTEGER NOT NULL DEFAULT 0,
    new_complaint_id INTEGER,
    error_message TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (import_error_id) REFERENCES import_errors(id) ON DELETE CASCADE,
    FOREIGN KEY (import_id) REFERENCES import_records(id) ON DELETE CASCADE,
    FOREIGN KEY (new_complaint_id) REFERENCES complaints(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'info' CHECK(type IN ('info', 'warning', 'success', 'error')),
    is_read INTEGER NOT NULL DEFAULT 0,
    related_complaint_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (related_complaint_id) REFERENCES complaints(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
  CREATE INDEX IF NOT EXISTS idx_complaints_created_by ON complaints(created_by);
  CREATE INDEX IF NOT EXISTS idx_complaints_assigned_to ON complaints(assigned_to);
  CREATE INDEX IF NOT EXISTS idx_complaints_complaint_no ON complaints(complaint_no);
  CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
  CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);
  CREATE INDEX IF NOT EXISTS idx_processing_records_complaint_id ON processing_records(complaint_id);
`;

const statements = SCHEMA_SQL.split(';').filter(s => s.trim());
for (const stmt of statements) {
  try {
    db.run(stmt);
  } catch (e) {
    // Table/index already exists, ignore
  }
}
save();

export default dbWrapper as DbWrapper;
export { save };
