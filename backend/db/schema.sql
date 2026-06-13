CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('optometrist', 'ophthalmologist', 'operation_supervisor')),
  name TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS examination_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_no TEXT UNIQUE NOT NULL,
  patient_name TEXT NOT NULL,
  patient_id_card TEXT NOT NULL,
  examination_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_review', 'archived')),
  current_handler INTEGER,
  created_by INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  deadline DATETIME NOT NULL,
  version INTEGER DEFAULT 1,
  is_overdue INTEGER DEFAULT 0,
  anomaly_reason TEXT,
  anomaly_handler_role TEXT,
  FOREIGN KEY (created_by) REFERENCES users(id),
  FOREIGN KEY (current_handler) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id INTEGER NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_path TEXT NOT NULL,
  uploaded_by INTEGER NOT NULL,
  uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('registration', 'verification', 'review')),
  FOREIGN KEY (record_id) REFERENCES examination_records(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS processing_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id INTEGER NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('create', 'submit', 'verify', 'reject', 'archive', 'return', 'anomaly_mark')),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  operator_id INTEGER NOT NULL,
  operator_role TEXT NOT NULL,
  remark TEXT,
  anomaly_reason TEXT,
  evidence_ids TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  version INTEGER,
  FOREIGN KEY (record_id) REFERENCES examination_records(id) ON DELETE CASCADE,
  FOREIGN KEY (operator_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS audit_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id INTEGER NOT NULL,
  note TEXT NOT NULL,
  operator_id INTEGER NOT NULL,
  operator_role TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (record_id) REFERENCES examination_records(id) ON DELETE CASCADE,
  FOREIGN KEY (operator_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS exception_reasons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  applicable_stage TEXT NOT NULL CHECK (applicable_stage IN ('registration', 'verification', 'review', 'all'))
);

CREATE INDEX IF NOT EXISTS idx_exam_status ON examination_records(status);
CREATE INDEX IF NOT EXISTS idx_exam_handler ON examination_records(current_handler);
CREATE INDEX IF NOT EXISTS idx_exam_deadline ON examination_records(deadline);
CREATE INDEX IF NOT EXISTS idx_exam_overdue ON examination_records(is_overdue);
CREATE INDEX IF NOT EXISTS idx_process_record ON processing_records(record_id);
CREATE INDEX IF NOT EXISTS idx_attach_record ON attachments(record_id);
CREATE INDEX IF NOT EXISTS idx_audit_record ON audit_notes(record_id);
