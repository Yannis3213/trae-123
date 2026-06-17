import { db } from './index.js'

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer_manager', 'operations_supervisor', 'branch_manager')),
      branch TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id TEXT PRIMARY KEY,
      complaint_no TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      complaint_content TEXT NOT NULL,
      stage TEXT NOT NULL CHECK(stage IN ('complaint_acceptance', 'liability_determination', 'return_visit_closure')),
      status TEXT NOT NULL CHECK(status IN ('pending_submit', 'submitted', 'returned', 'resubmitted', 'completed')),
      current_handler_id TEXT NOT NULL REFERENCES users(id),
      overdue INTEGER NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 1,
      exception_reason TEXT,
      responsible_person TEXT,
      responsibility_result TEXT,
      rectification_plan TEXT,
      visit_result TEXT,
      visit_satisfaction TEXT,
      audit_remark TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
      file_name TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      file_type TEXT NOT NULL,
      file_path TEXT NOT NULL,
      uploaded_by TEXT NOT NULL REFERENCES users(id),
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS process_records (
      id TEXT PRIMARY KEY,
      complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
      operator_id TEXT NOT NULL REFERENCES users(id),
      action TEXT NOT NULL,
      from_stage TEXT,
      to_stage TEXT,
      from_status TEXT,
      to_status TEXT,
      comment TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id TEXT PRIMARY KEY,
      complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id TEXT PRIMARY KEY,
      batch_no TEXT NOT NULL UNIQUE,
      source TEXT NOT NULL,
      total_rows INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      duplicate_count INTEGER NOT NULL DEFAULT 0,
      diff_count INTEGER NOT NULL DEFAULT 0,
      imported_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS import_rows (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
      complaint_no TEXT NOT NULL,
      complaint_id TEXT REFERENCES complaints(id) ON DELETE SET NULL,
      raw_data TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('success', 'failed', 'duplicate', 'diff', 'imported')),
      error_message TEXT,
      diff_detail TEXT,
      is_duplicate INTEGER NOT NULL DEFAULT 0,
      customer_name TEXT,
      raw_batch TEXT,
      intercept_time TEXT,
      reason TEXT
    );
  `)

  try { db.exec(`ALTER TABLE complaints ADD COLUMN responsible_person TEXT`) } catch (e) {}
  try { db.exec(`ALTER TABLE complaints ADD COLUMN responsibility_result TEXT`) } catch (e) {}
  try { db.exec(`ALTER TABLE complaints ADD COLUMN rectification_plan TEXT`) } catch (e) {}
  try { db.exec(`ALTER TABLE complaints ADD COLUMN visit_result TEXT`) } catch (e) {}
  try { db.exec(`ALTER TABLE complaints ADD COLUMN visit_satisfaction TEXT`) } catch (e) {}
  try { db.exec(`ALTER TABLE complaints ADD COLUMN audit_remark TEXT`) } catch (e) {}
  try { db.exec(`ALTER TABLE import_rows ADD COLUMN customer_name TEXT`) } catch (e) {}
  try { db.exec(`ALTER TABLE import_rows ADD COLUMN raw_batch TEXT`) } catch (e) {}
  try { db.exec(`ALTER TABLE import_rows ADD COLUMN intercept_time TEXT`) } catch (e) {}
  try { db.exec(`ALTER TABLE import_rows ADD COLUMN reason TEXT`) } catch (e) {}
  try { db.exec(`ALTER TABLE import_rows ADD COLUMN complaint_id TEXT REFERENCES complaints(id) ON DELETE SET NULL`) } catch (e) {}

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
    CREATE INDEX IF NOT EXISTS idx_complaints_stage ON complaints(stage);
    CREATE INDEX IF NOT EXISTS idx_complaints_handler ON complaints(current_handler_id);
    CREATE INDEX IF NOT EXISTS idx_complaints_overdue ON complaints(overdue);
    CREATE INDEX IF NOT EXISTS idx_attachments_complaint ON attachments(complaint_id);
    CREATE INDEX IF NOT EXISTS idx_process_records_complaint ON process_records(complaint_id);
    CREATE INDEX IF NOT EXISTS idx_audit_notes_complaint ON audit_notes(complaint_id);
    CREATE INDEX IF NOT EXISTS idx_import_rows_batch ON import_rows(batch_id);
    CREATE INDEX IF NOT EXISTS idx_import_rows_status ON import_rows(status);
  `)
}
