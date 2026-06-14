CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('registrar', 'supervisor', 'reviewer')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS witness_sampling_forms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_no TEXT NOT NULL UNIQUE,
  project_name TEXT NOT NULL,
  sampling_location TEXT NOT NULL,
  sampling_date TEXT NOT NULL,
  material_name TEXT NOT NULL,
  material_spec TEXT DEFAULT '',
  sample_quantity TEXT NOT NULL,
  sample_unit TEXT DEFAULT '',
  deadline TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'pending_supervisor', 'pending_reviewer', 'returned', 'archived')),
  current_handler_role TEXT NOT NULL DEFAULT 'registrar',
  current_handler_id INTEGER DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  return_reason TEXT DEFAULT '',
  created_by INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS material_witnesses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id INTEGER NOT NULL,
  witness_method TEXT NOT NULL,
  witness_result TEXT NOT NULL,
  witness_person TEXT NOT NULL,
  witness_date TEXT NOT NULL,
  description TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS testing_registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id INTEGER NOT NULL,
  test_item TEXT NOT NULL,
  test_standard TEXT DEFAULT '',
  test_institution TEXT NOT NULL,
  sent_date TEXT NOT NULL,
  expected_return_date TEXT NOT NULL,
  sample_condition TEXT DEFAULT '',
  description TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_recoveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id INTEGER NOT NULL,
  report_no TEXT NOT NULL,
  report_date TEXT NOT NULL,
  test_result TEXT NOT NULL,
  conclusion TEXT NOT NULL,
  receiver TEXT NOT NULL,
  receive_date TEXT NOT NULL,
  description TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS processing_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  operator_id INTEGER NOT NULL,
  operator_name TEXT NOT NULL,
  operator_role TEXT NOT NULL,
  opinion TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  form_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  before_status TEXT NOT NULL,
  after_status TEXT NOT NULL,
  operator_id INTEGER NOT NULL,
  operator_name TEXT NOT NULL,
  operator_role TEXT NOT NULL,
  detail TEXT DEFAULT '',
  failure_reason TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO users (username, display_name, role) VALUES ('zhangsan', '张三(登记员)', 'registrar');
INSERT OR IGNORE INTO users (username, display_name, role) VALUES ('lisi', '李四(审核主管)', 'supervisor');
INSERT OR IGNORE INTO users (username, display_name, role) VALUES ('wangwu', '王五(复核负责人)', 'reviewer');
