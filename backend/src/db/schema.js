export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  real_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer_service', 'safety_supervisor', 'operations_manager')),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS import_batches (
  id TEXT PRIMARY KEY,
  batch_no TEXT UNIQUE NOT NULL,
  source TEXT NOT NULL,
  offline_ledger_no TEXT,
  import_date TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  imported_by TEXT NOT NULL,
  total_records INTEGER NOT NULL DEFAULT 0,
  success_records INTEGER NOT NULL DEFAULT 0,
  failed_records INTEGER NOT NULL DEFAULT 0,
  remark TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (imported_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS meter_replace_applications (
  id TEXT PRIMARY KEY,
  application_no TEXT UNIQUE NOT NULL,
  batch_id TEXT,
  customer_name TEXT NOT NULL,
  customer_address TEXT NOT NULL,
  customer_phone TEXT,
  old_meter_no TEXT NOT NULL,
  new_meter_no TEXT,
  meter_type TEXT,
  replace_reason TEXT,
  application_source TEXT NOT NULL DEFAULT 'batch_import',
  deadline_date TEXT,
  current_status TEXT NOT NULL DEFAULT 'pending_dispatch' CHECK (
    current_status IN (
      'pending_dispatch',
      'material_missing',
      'processing',
      'returned_correction',
      'timeout_overdue',
      'closed'
    )
  ),
  current_handler TEXT,
  assignee TEXT,
  dispatch_verified INTEGER NOT NULL DEFAULT 0,
  dispatch_verified_at TEXT,
  dispatch_verified_by TEXT,
  exception_reason TEXT,
  next_action TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (batch_id) REFERENCES import_batches(id),
  FOREIGN KEY (current_handler) REFERENCES users(id),
  FOREIGN KEY (assignee) REFERENCES users(id),
  FOREIGN KEY (dispatch_verified_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  evidence_type TEXT NOT NULL CHECK (
    evidence_type IN (
      'customer_application',
      'identity_verification',
      'site_survey',
      'meter_replacement',
      'construction_dispatch',
      'acceptance_confirmation',
      'pressure_test',
      'other'
    )
  ),
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_size INTEGER,
  uploaded_by TEXT NOT NULL,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  remark TEXT,
  FOREIGN KEY (application_id) REFERENCES meter_replace_applications(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS processing_records (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  action_type TEXT NOT NULL CHECK (
    action_type IN (
      'create',
      'dispatch',
      'submit_material',
      'return_material',
      'start_process',
      'verify_meter',
      'verify_dispatch',
      'confirm_acceptance',
      'assign_handler',
      'return_correction',
      'mark_timeout',
      'close',
      'reopen',
      'note'
    )
  ),
  from_status TEXT,
  to_status TEXT,
  operator_id TEXT NOT NULL,
  operator_role TEXT NOT NULL,
  remark TEXT,
  operation_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  version_before INTEGER,
  version_after INTEGER,
  batch_operation_id TEXT,
  FOREIGN KEY (application_id) REFERENCES meter_replace_applications(id) ON DELETE CASCADE,
  FOREIGN KEY (operator_id) REFERENCES users(id),
  FOREIGN KEY (batch_operation_id) REFERENCES batch_operations(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS audit_notes (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_role TEXT NOT NULL,
  content TEXT NOT NULL,
  note_type TEXT DEFAULT 'general' CHECK (note_type IN ('general', 'exception', 'correction', 'approval')),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (application_id) REFERENCES meter_replace_applications(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS processing_exceptions (
  id TEXT PRIMARY KEY,
  application_id TEXT,
  batch_operation_id TEXT,
  import_batch_id TEXT,
  exception_type TEXT NOT NULL CHECK (
    exception_type IN (
      'material_missing',
      'permission_denied',
      'status_conflict',
      'version_conflict',
      'version_missing',
      'handler_mismatch',
      'evidence_missing',
      'duplicate_submission',
      'timeout',
      'data_conflict',
      'cover_request',
      'dispatch_not_verified',
      'not_found'
    )
  ),
  exception_detail TEXT NOT NULL,
  error_code TEXT,
  retryable INTEGER NOT NULL DEFAULT 0,
  version_before INTEGER,
  version_after INTEGER,
  operator_id TEXT,
  operator_role TEXT,
  handler_id TEXT,
  handled_at TEXT,
  resolution TEXT,
  is_resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (application_id) REFERENCES meter_replace_applications(id) ON DELETE CASCADE,
  FOREIGN KEY (batch_operation_id) REFERENCES batch_operations(id) ON DELETE CASCADE,
  FOREIGN KEY (import_batch_id) REFERENCES import_batches(id) ON DELETE CASCADE,
  FOREIGN KEY (operator_id) REFERENCES users(id),
  FOREIGN KEY (handler_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS batch_operations (
  id TEXT PRIMARY KEY,
  operation_type TEXT NOT NULL CHECK (operation_type IN ('batch_dispatch','batch_acceptance','batch_verify','batch_close','batch_assign','batch_retry')),
  operator_id TEXT NOT NULL,
  operator_role TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  success_count INTEGER NOT NULL DEFAULT 0,
  fail_count INTEGER NOT NULL DEFAULT 0,
  operation_params TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  remark TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (operator_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS batch_operation_items (
  id TEXT PRIMARY KEY,
  batch_operation_id TEXT NOT NULL,
  application_id TEXT,
  application_no TEXT,
  is_success INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  error_message TEXT,
  retryable INTEGER NOT NULL DEFAULT 0,
  retried INTEGER NOT NULL DEFAULT 0,
  version_before INTEGER,
  version_after INTEGER,
  operator_id TEXT,
  operator_role TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (batch_operation_id) REFERENCES batch_operations(id) ON DELETE CASCADE,
  FOREIGN KEY (application_id) REFERENCES meter_replace_applications(id) ON DELETE SET NULL,
  FOREIGN KEY (operator_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS import_batch_results (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  old_meter_no TEXT,
  application_id TEXT,
  application_no TEXT,
  is_success INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  error_message TEXT,
  conflict_type TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  FOREIGN KEY (batch_id) REFERENCES import_batches(id) ON DELETE CASCADE,
  FOREIGN KEY (application_id) REFERENCES meter_replace_applications(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS evidence_requirements (
  status TEXT NOT NULL,
  role TEXT NOT NULL,
  required_evidence TEXT NOT NULL,
  PRIMARY KEY (status, role, required_evidence)
);

CREATE INDEX IF NOT EXISTS idx_applications_status ON meter_replace_applications(current_status);
CREATE INDEX IF NOT EXISTS idx_applications_handler ON meter_replace_applications(current_handler);
CREATE INDEX IF NOT EXISTS idx_applications_batch ON meter_replace_applications(batch_id);
CREATE INDEX IF NOT EXISTS idx_applications_dispatch ON meter_replace_applications(dispatch_verified);
CREATE INDEX IF NOT EXISTS idx_records_application ON processing_records(application_id);
CREATE INDEX IF NOT EXISTS idx_records_operator ON processing_records(operator_id);
CREATE INDEX IF NOT EXISTS idx_attachments_application ON attachments(application_id);
CREATE INDEX IF NOT EXISTS idx_audit_application ON audit_notes(application_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_application ON processing_exceptions(application_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_batch ON processing_exceptions(batch_operation_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_import ON processing_exceptions(import_batch_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_resolved ON processing_exceptions(is_resolved);
CREATE INDEX IF NOT EXISTS idx_batch_ops_operator ON batch_operations(operator_id);
CREATE INDEX IF NOT EXISTS idx_batch_items_op ON batch_operation_items(batch_operation_id);
CREATE INDEX IF NOT EXISTS idx_batch_items_retry ON batch_operation_items(retryable, retried);
CREATE INDEX IF NOT EXISTS idx_import_results_batch ON import_batch_results(batch_id);
`;

export const EVIDENCE_REQUIREMENTS = [
  { status: 'pending_dispatch', role: 'customer_service', required_evidence: 'customer_application' },
  { status: 'pending_dispatch', role: 'customer_service', required_evidence: 'identity_verification' },
  { status: 'processing', role: 'safety_supervisor', required_evidence: 'site_survey' },
  { status: 'processing', role: 'safety_supervisor', required_evidence: 'meter_replacement' },
  { status: 'processing', role: 'safety_supervisor', required_evidence: 'construction_dispatch' },
  { status: 'processing', role: 'operations_manager', required_evidence: 'acceptance_confirmation' },
  { status: 'processing', role: 'operations_manager', required_evidence: 'pressure_test' },
];
