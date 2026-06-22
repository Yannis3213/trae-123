import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'checkin.db');
const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS checkin_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      record_no TEXT UNIQUE NOT NULL,
      passenger_name TEXT NOT NULL,
      id_card_no TEXT NOT NULL,
      flight_no TEXT NOT NULL,
      departure TEXT NOT NULL,
      destination TEXT NOT NULL,
      departure_date TEXT NOT NULL,
      seat_no TEXT,
      gate TEXT,
      boarding_time TEXT,
      checkin_status TEXT DEFAULT 'pending',
      baggage_status TEXT DEFAULT 'pending',
      overall_status TEXT DEFAULT 'pending_correction',
      current_handler_role TEXT DEFAULT 'checkin_staff',
      last_handler TEXT,
      last_opinion TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      is_deleted INTEGER DEFAULT 0,
      version INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS baggage_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      checkin_record_id INTEGER NOT NULL,
      baggage_tag TEXT NOT NULL,
      weight REAL NOT NULL,
      type TEXT DEFAULT 'checked',
      is_verified INTEGER DEFAULT 0,
      verified_at TEXT,
      verified_by TEXT,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (checkin_record_id) REFERENCES checkin_records(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS processing_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      checkin_record_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      handler TEXT NOT NULL,
      handler_role TEXT NOT NULL,
      opinion TEXT,
      evidence TEXT,
      exception_reason TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (checkin_record_id) REFERENCES checkin_records(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      checkin_record_id INTEGER NOT NULL,
      processing_record_id INTEGER,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER,
      file_type TEXT,
      uploaded_by TEXT,
      uploaded_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (checkin_record_id) REFERENCES checkin_records(id) ON DELETE CASCADE,
      FOREIGN KEY (processing_record_id) REFERENCES processing_records(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      checkin_record_id INTEGER NOT NULL,
      note TEXT NOT NULL,
      operator TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (checkin_record_id) REFERENCES checkin_records(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      real_name TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  try {
    db.exec('CREATE INDEX IF NOT EXISTS idx_checkin_status ON checkin_records(overall_status)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_checkin_handler_role ON checkin_records(current_handler_role)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_processing_record ON processing_records(checkin_record_id)');
    db.exec('CREATE INDEX IF NOT EXISTS idx_attachments_record ON attachments(checkin_record_id)');
  } catch (e) {
    // ignore index errors
  }

  return db;
}

export function runSql(sql: string, params: any[] = []): { lastInsertRowid: number; changes: number } {
  const stmt = db.prepare(sql);
  const result = stmt.run(...params);
  return {
    lastInsertRowid: Number(result.lastInsertRowid),
    changes: Number(result.changes),
  };
}

export function queryOne(sql: string, params: any[] = []): Record<string, any> | undefined {
  const stmt = db.prepare(sql);
  const row = stmt.get(...params);
  return row as Record<string, any> | undefined;
}

export function queryAll(sql: string, params: any[] = []): Record<string, any>[] {
  const stmt = db.prepare(sql);
  const rows = stmt.all(...params);
  return rows as Record<string, any>[];
}

export default db;
