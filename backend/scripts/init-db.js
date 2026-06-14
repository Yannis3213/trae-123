import { db } from '../db.js'

const init = () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      product_line TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL,
      current_role TEXT NOT NULL,
      current_handler TEXT,
      submitter TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      deadline TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      is_overdue INTEGER NOT NULL DEFAULT 0,
      feedback_status TEXT NOT NULL DEFAULT 'pending',
      review_status TEXT NOT NULL DEFAULT 'pending',
      visit_status TEXT NOT NULL DEFAULT 'pending',
      exception_reason TEXT,
      import_batch_id TEXT
    );

    CREATE TABLE IF NOT EXISTS ticket_modules (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      module_key TEXT NOT NULL,
      content TEXT,
      evidence TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      module_key TEXT,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      uploaded_by TEXT NOT NULL,
      uploaded_at TEXT NOT NULL,
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS process_records (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      batch_id TEXT,
      handler_id TEXT NOT NULL,
      handler_name TEXT NOT NULL,
      handler_role TEXT NOT NULL,
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      action TEXT NOT NULL,
      opinion TEXT,
      is_exception INTEGER NOT NULL DEFAULT 0,
      exception_reason TEXT,
      version INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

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

    CREATE TABLE IF NOT EXISTS audit_notes (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id TEXT PRIMARY KEY,
      batch_no TEXT UNIQUE NOT NULL,
      source TEXT NOT NULL,
      total_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      failed_count INTEGER NOT NULL DEFAULT 0,
      conflict_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'processing',
      imported_by TEXT NOT NULL,
      imported_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS import_records (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      ticket_id TEXT,
      row_data TEXT,
      status TEXT NOT NULL,
      reason TEXT,
      diff TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (batch_id) REFERENCES import_batches(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_tickets_current_role ON tickets(current_role);
    CREATE INDEX IF NOT EXISTS idx_tickets_current_handler ON tickets(current_handler);
    CREATE INDEX IF NOT EXISTS idx_tickets_code ON tickets(code);
    CREATE INDEX IF NOT EXISTS idx_tickets_import_batch ON tickets(import_batch_id);
    CREATE INDEX IF NOT EXISTS idx_ticket_modules_ticket ON ticket_modules(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_ticket ON attachments(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_process_records_ticket ON process_records(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_process_records_batch ON process_records(batch_id);
    CREATE INDEX IF NOT EXISTS idx_batch_audits_created ON batch_audits(created_at);
    CREATE INDEX IF NOT EXISTS idx_batch_fail_items_batch ON batch_fail_items(batch_id);
    CREATE INDEX IF NOT EXISTS idx_batch_fail_items_ticket ON batch_fail_items(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_audit_notes_ticket ON audit_notes(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_import_records_batch ON import_records(batch_id);
  `)

  const cols = db.prepare('PRAGMA table_info(process_records)').all().map(c => c.name)
  if (!cols.includes('batch_id')) {
    db.prepare('ALTER TABLE process_records ADD COLUMN batch_id TEXT').run()
  }

  console.log('数据库初始化完成')
}

init()
