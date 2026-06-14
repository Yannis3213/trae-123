CREATE TABLE IF NOT EXISTS loss_records (
  id TEXT PRIMARY KEY,
  record_no TEXT NOT NULL UNIQUE,
  product_name TEXT NOT NULL,
  product_category TEXT NOT NULL,
  loss_quantity REAL NOT NULL,
  loss_amount REAL NOT NULL,
  loss_reason TEXT NOT NULL,
  exception_type TEXT,
  status TEXT NOT NULL DEFAULT '待提交',
  business_module TEXT NOT NULL,
  current_handler TEXT NOT NULL,
  current_handler_role TEXT NOT NULL,
  created_by TEXT NOT NULL,
  deadline TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (record_id) REFERENCES loss_records(id)
);

CREATE TABLE IF NOT EXISTS processing_records (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  handler_name TEXT NOT NULL,
  handler_role TEXT NOT NULL,
  action TEXT NOT NULL,
  opinion TEXT DEFAULT '',
  audit_note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (record_id) REFERENCES loss_records(id)
);

CREATE TABLE IF NOT EXISTS processing_attachments (
  id TEXT PRIMARY KEY,
  processing_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (processing_id) REFERENCES processing_records(id)
);

CREATE TABLE IF NOT EXISTS audit_notes (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  FOREIGN KEY (record_id) REFERENCES loss_records(id)
);

CREATE INDEX IF NOT EXISTS idx_loss_records_status ON loss_records(status);
CREATE INDEX IF NOT EXISTS idx_loss_records_handler ON loss_records(current_handler);
CREATE INDEX IF NOT EXISTS idx_loss_records_module ON loss_records(business_module);
CREATE INDEX IF NOT EXISTS idx_loss_records_deadline ON loss_records(deadline);
CREATE INDEX IF NOT EXISTS idx_attachments_record ON attachments(record_id);
CREATE INDEX IF NOT EXISTS idx_processing_records_record ON processing_records(record_id);
CREATE INDEX IF NOT EXISTS idx_audit_notes_record ON audit_notes(record_id);
