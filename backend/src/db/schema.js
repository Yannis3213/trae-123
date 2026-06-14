const TABLES = {
  USERS: `
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      real_name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      phone TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `,
  EXCEPTION_ORDERS: `
    CREATE TABLE IF NOT EXISTS exception_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT UNIQUE NOT NULL,
      transport_order_no TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      exception_type TEXT NOT NULL,
      exception_level TEXT NOT NULL DEFAULT 'normal',
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_dispatch',
      current_handler TEXT,
      creator_id INTEGER NOT NULL,
      creator_name TEXT NOT NULL,
      due_date DATETIME NOT NULL,
      actual_close_date DATETIME,
      version INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (creator_id) REFERENCES users(id)
    )
  `,
  EXCEPTION_REASONS: `
    CREATE TABLE IF NOT EXISTS exception_reasons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exception_order_id INTEGER NOT NULL,
      reason_type TEXT NOT NULL,
      reason_detail TEXT NOT NULL,
      responsible_party TEXT NOT NULL,
      identified_by INTEGER NOT NULL,
      identified_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (exception_order_id) REFERENCES exception_orders(id),
      FOREIGN KEY (identified_by) REFERENCES users(id)
    )
  `,
  ATTACHMENTS: `
    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exception_order_id INTEGER NOT NULL,
      evidence_type TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER,
      uploaded_by INTEGER NOT NULL,
      uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (exception_order_id) REFERENCES exception_orders(id),
      FOREIGN KEY (uploaded_by) REFERENCES users(id)
    )
  `,
  PROCESSING_RECORDS: `
    CREATE TABLE IF NOT EXISTS processing_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exception_order_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      handler_id INTEGER NOT NULL,
      handler_name TEXT NOT NULL,
      handler_role TEXT NOT NULL,
      remark TEXT,
      previous_version INTEGER,
      new_version INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (exception_order_id) REFERENCES exception_orders(id),
      FOREIGN KEY (handler_id) REFERENCES users(id)
    )
  `,
  AUDIT_NOTES: `
    CREATE TABLE IF NOT EXISTS audit_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exception_order_id INTEGER NOT NULL,
      note_type TEXT NOT NULL,
      content TEXT NOT NULL,
      author_id INTEGER NOT NULL,
      author_name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (exception_order_id) REFERENCES exception_orders(id),
      FOREIGN KEY (author_id) REFERENCES users(id)
    )
  `,
  EVIDENCE_CHAIN: `
    CREATE TABLE IF NOT EXISTS evidence_chain (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exception_order_id INTEGER NOT NULL,
      stage TEXT NOT NULL,
      evidence_type TEXT NOT NULL,
      evidence_content TEXT NOT NULL,
      is_complete INTEGER NOT NULL DEFAULT 0,
      completed_at DATETIME,
      operator_id INTEGER,
      operator_name TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (exception_order_id) REFERENCES exception_orders(id),
      FOREIGN KEY (operator_id) REFERENCES users(id)
    )
  `
};

const INDICES = [
  'CREATE INDEX IF NOT EXISTS idx_orders_status ON exception_orders(status)',
  'CREATE INDEX IF NOT EXISTS idx_orders_handler ON exception_orders(current_handler)',
  'CREATE INDEX IF NOT EXISTS idx_orders_due_date ON exception_orders(due_date)',
  'CREATE INDEX IF NOT EXISTS idx_orders_creator ON exception_orders(creator_id)',
  'CREATE INDEX IF NOT EXISTS idx_records_order ON processing_records(exception_order_id)',
  'CREATE INDEX IF NOT EXISTS idx_evidence_order ON evidence_chain(exception_order_id)',
  'CREATE INDEX IF NOT EXISTS idx_attachments_order ON attachments(exception_order_id)',
  'CREATE INDEX IF NOT EXISTS idx_reasons_order ON exception_reasons(exception_order_id)',
  'CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_notes(exception_order_id)'
];

module.exports = { TABLES, INDICES };
