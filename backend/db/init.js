const db = require('../utils/db');

function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS credit_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_no TEXT UNIQUE NOT NULL,
      merchant_name TEXT NOT NULL,
      credit_limit REAL NOT NULL DEFAULT 0,
      account_period_days INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'DRAFT',
      status_text TEXT NOT NULL DEFAULT '待提交',
      current_module TEXT,
      current_handler TEXT,
      current_handler_role TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_by_role TEXT NOT NULL,
      import_batch_id INTEGER,
      source TEXT DEFAULT 'ONLINE',
      offline_ledger_no TEXT,
      abnormal_reason TEXT,
      audit_remark TEXT,
      previous_status TEXT,
      previous_module TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL,
      module_type TEXT NOT NULL,
      evidence_type TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_url TEXT NOT NULL,
      uploaded_by TEXT NOT NULL,
      uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (application_id) REFERENCES credit_applications(id)
    );

    CREATE TABLE IF NOT EXISTS processing_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL,
      module_type TEXT,
      action TEXT NOT NULL,
      action_text TEXT,
      from_status TEXT,
      to_status TEXT,
      handler TEXT NOT NULL,
      handler_role TEXT NOT NULL,
      remark TEXT,
      evidence_required INTEGER DEFAULT 0,
      evidence_provided INTEGER DEFAULT 0,
      version INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (application_id) REFERENCES credit_applications(id)
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER,
      batch_id INTEGER,
      action TEXT NOT NULL,
      operator TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      detail TEXT,
      ip_address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS exception_reasons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL,
      module_type TEXT NOT NULL,
      reason_type TEXT NOT NULL,
      description TEXT NOT NULL,
      reported_by TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      resolved_at DATETIME,
      FOREIGN KEY (application_id) REFERENCES credit_applications(id)
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      file_name TEXT NOT NULL,
      source TEXT NOT NULL,
      total_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      imported_by TEXT NOT NULL,
      imported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'PROCESSING',
      remark TEXT
    );

    CREATE TABLE IF NOT EXISTS import_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id INTEGER NOT NULL,
      row_index INTEGER NOT NULL,
      application_no TEXT,
      merchant_name TEXT,
      application_id INTEGER,
      status TEXT NOT NULL,
      error_message TEXT,
      error_code TEXT,
      raw_data TEXT,
      source TEXT DEFAULT 'OFFLINE_LEDGER',
      offline_ledger_no TEXT,
      diff_result TEXT,
      is_exception_written INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (batch_id) REFERENCES import_batches(id)
    );

    CREATE INDEX IF NOT EXISTS idx_applications_status ON credit_applications(status);
    CREATE INDEX IF NOT EXISTS idx_applications_created_by ON credit_applications(created_by);
    CREATE INDEX IF NOT EXISTS idx_applications_current_handler ON credit_applications(current_handler);
    CREATE INDEX IF NOT EXISTS idx_records_application_id ON processing_records(application_id);
    CREATE INDEX IF NOT EXISTS idx_audit_application_id ON audit_notes(application_id);
    CREATE INDEX IF NOT EXISTS idx_exception_application_id ON exception_reasons(application_id);
  `);

  const users = [
    { username: 'clerk1', name: '张登记', role: 'credit_clerk' },
    { username: 'clerk2', name: '李登记', role: 'credit_clerk' },
    { username: 'supervisor1', name: '王主管', role: 'credit_supervisor' },
    { username: 'supervisor2', name: '赵主管', role: 'credit_supervisor' },
    { username: 'reviewer1', name: '钱复核', role: 'platform_reviewer' },
    { username: 'merchant_op1', name: '孙运营', role: 'merchant_operations' },
    { username: 'invest1', name: '周招商', role: 'platform_investment' }
  ];

  function columnExists(tableName, columnName) {
    const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
    return cols.some(c => c.name === columnName);
  }

  function addColumnIfMissing(tableName, columnName, definition) {
    if (!columnExists(tableName, columnName)) {
      try {
        db.prepare(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`).run();
        console.log(`  ✅ 升级 ${tableName}：新增列 ${columnName}`);
      } catch (e) {
        console.error(`  ❌ 升级 ${tableName} 失败: ${e.message}`);
      }
    }
  }

  addColumnIfMissing('import_records', 'error_code', 'TEXT');
  addColumnIfMissing('import_records', 'source', "TEXT DEFAULT 'OFFLINE_LEDGER'");
  addColumnIfMissing('import_records', 'offline_ledger_no', 'TEXT');
  addColumnIfMissing('import_records', 'diff_result', 'TEXT');
  addColumnIfMissing('import_records', 'is_exception_written', 'INTEGER DEFAULT 0');
  addColumnIfMissing('import_records', 'validation_summary', 'TEXT');

  addColumnIfMissing('credit_applications', 'previous_status', 'TEXT');
  addColumnIfMissing('credit_applications', 'previous_module', 'TEXT');

  addColumnIfMissing('exception_reasons', 'batch_id', 'INTEGER');
  addColumnIfMissing('exception_reasons', 'import_record_id', 'INTEGER');
  addColumnIfMissing('exception_reasons', 'resolution_note', 'TEXT');
  addColumnIfMissing('exception_reasons', 'resolved_by', 'TEXT');

  addColumnIfMissing('processing_records', 'import_record_id', 'INTEGER');
  addColumnIfMissing('processing_records', 'batch_id', 'INTEGER');
  addColumnIfMissing('audit_notes', 'import_record_id', 'INTEGER');

  const insertUser = db.prepare('INSERT OR IGNORE INTO users (username, name, role) VALUES (?, ?, ?)');
  const insertTx = db.transaction((userList) => {
    for (const user of userList) {
      insertUser.run(user.username, user.name, user.role);
    }
  });
  insertTx(users);

  console.log('数据库初始化完成');
  console.log('已创建表: users, credit_applications, attachments, processing_records, audit_notes, exception_reasons, import_batches, import_records');
  console.log('已初始化 7 个测试用户');
}

if (require.main === module) {
  initDatabase();
}

module.exports = initDatabase;
