import Database from 'better-sqlite3'
import { CONFIG } from './config.js'
import fs from 'fs'
import path from 'path'

const dbDir = path.dirname(CONFIG.DB_PATH)
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true })
}

if (!fs.existsSync(CONFIG.UPLOAD_DIR)) {
  fs.mkdirSync(CONFIG.UPLOAD_DIR, { recursive: true })
}

export const db = new Database(CONFIG.DB_PATH)
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

const ensureCols = () => {
  try {
    const prCols = db.prepare('PRAGMA table_info(process_records)').all().map(c => c.name)
    if (!prCols.includes('batch_id')) db.prepare('ALTER TABLE process_records ADD COLUMN batch_id TEXT').run()
  } catch (_) {}
  try {
    db.prepare(`SELECT 1 FROM batch_audits LIMIT 1`).get()
  } catch (_) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS batch_audits (
        id TEXT PRIMARY KEY,
        batch_no TEXT UNIQUE NOT NULL,
        action TEXT NOT NULL,
        opinion TEXT,
        total_count INTEGER NOT NULL DEFAULT 0,
        success_count INTEGER NOT NULL DEFAULT 0,
        failed_count INTEGER NOT NULL DEFAULT 0,
        operator_id TEXT NOT NULL,
        operator_name TEXT NOT NULL,
        operator_role TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_process_records_batch ON process_records(batch_id);
      CREATE INDEX IF NOT EXISTS idx_batch_audits_created ON batch_audits(created_at);
    `)
  }
  try {
    db.prepare(`SELECT 1 FROM batch_fail_items LIMIT 1`).get()
  } catch (_) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS batch_fail_items (
        id TEXT PRIMARY KEY,
        batch_id TEXT NOT NULL,
        ticket_id TEXT,
        ticket_code TEXT,
        error_type TEXT NOT NULL,
        reason TEXT NOT NULL,
        is_valid_ticket INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        FOREIGN KEY (batch_id) REFERENCES batch_audits(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_batch_fail_items_batch ON batch_fail_items(batch_id);
      CREATE INDEX IF NOT EXISTS idx_batch_fail_items_ticket ON batch_fail_items(ticket_id);
    `)
  }
}
ensureCols()
