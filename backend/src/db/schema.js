import Database from 'better-sqlite3';
import { DB_PATH } from '../config.js';
import fs from 'fs';
import path from 'path';

const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('招商专员', '招商主管', '园区负责人')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      filename TEXT NOT NULL,
      source TEXT NOT NULL,
      imported_by INTEGER REFERENCES users(id),
      total_count INTEGER DEFAULT 0,
      success_count INTEGER DEFAULT 0,
      fail_count INTEGER DEFAULT 0,
      offline_ledger_ref TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS policy_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      claim_no TEXT UNIQUE NOT NULL,
      company_name TEXT NOT NULL,
      policy_type TEXT NOT NULL,
      claim_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT '待分派' CHECK(status IN ('待分派', '已转办', '已回访', '退回补正')),
      current_module TEXT NOT NULL DEFAULT '政策兑现单登记' CHECK(current_module IN ('政策兑现', '材料核验', '政策兑现单登记')),
      current_handler INTEGER REFERENCES users(id),
      previous_handler INTEGER REFERENCES users(id),
      previous_opinion TEXT,
      previous_remark TEXT,
      exception_reason TEXT,
      exception_type TEXT,
      version INTEGER DEFAULT 1,
      batch_id INTEGER REFERENCES import_batches(id),
      offline_ledger_no TEXT,
      source TEXT,
      data_diff TEXT,
      is_overdue INTEGER DEFAULT 0,
      is_timeout INTEGER DEFAULT 0,
      due_date DATE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      claim_id INTEGER NOT NULL REFERENCES policy_claims(id) ON DELETE CASCADE,
      evidence_type TEXT NOT NULL,
      filename TEXT NOT NULL,
      file_path TEXT NOT NULL,
      uploaded_by INTEGER REFERENCES users(id),
      uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS processing_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      claim_id INTEGER NOT NULL REFERENCES policy_claims(id) ON DELETE CASCADE,
      module TEXT NOT NULL,
      handler_id INTEGER REFERENCES users(id),
      handler_name TEXT NOT NULL,
      handler_role TEXT NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT NOT NULL,
      to_status TEXT,
      opinion TEXT,
      remark TEXT,
      correction_reason TEXT,
      return_reason TEXT,
      has_evidence INTEGER DEFAULT 0,
      evidence_missing TEXT,
      version INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      claim_id INTEGER REFERENCES policy_claims(id),
      user_id INTEGER REFERENCES users(id),
      user_name TEXT NOT NULL,
      action TEXT NOT NULL,
      module TEXT,
      old_value TEXT,
      new_value TEXT,
      ip TEXT,
      batch_no TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS exception_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      claim_id INTEGER NOT NULL REFERENCES policy_claims(id) ON DELETE CASCADE,
      exception_type TEXT NOT NULL,
      exception_reason TEXT NOT NULL,
      detected_by INTEGER REFERENCES users(id),
      detected_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      resolved INTEGER DEFAULT 0,
      resolved_at DATETIME,
      resolved_by INTEGER REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS batch_operation_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_operation_id TEXT NOT NULL,
      claim_id INTEGER REFERENCES policy_claims(id),
      claim_no TEXT NOT NULL,
      success INTEGER NOT NULL,
      reason TEXT,
      operation_type TEXT NOT NULL,
      operator_id INTEGER REFERENCES users(id),
      retry_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_claims_status ON policy_claims(status);
    CREATE INDEX IF NOT EXISTS idx_claims_module ON policy_claims(current_module);
    CREATE INDEX IF NOT EXISTS idx_claims_handler ON policy_claims(current_handler);
    CREATE INDEX IF NOT EXISTS idx_claims_batch ON policy_claims(batch_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_claim ON attachments(claim_id);
    CREATE INDEX IF NOT EXISTS idx_records_claim ON processing_records(claim_id);
    CREATE INDEX IF NOT EXISTS idx_audit_claim ON audit_logs(claim_id);
    CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);
    CREATE INDEX IF NOT EXISTS idx_exceptions_claim ON exception_records(claim_id);
    CREATE INDEX IF NOT EXISTS idx_batch_results_op ON batch_operation_results(batch_operation_id);
  `);

  const columns = db.prepare("PRAGMA table_info(batch_operation_results)").all();
  const hasRetryCount = columns.some(c => c.name === 'retry_count');
  if (!hasRetryCount) {
    db.exec("ALTER TABLE batch_operation_results ADD COLUMN retry_count INTEGER DEFAULT 0");
  }
}

export function getDb() {
  return db;
}
