const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

let db;

function init() {
  const dbPath = path.join(__dirname, 'appointments.db');
  const dbExists = fs.existsSync(dbPath);

  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  if (!dbExists) {
    createTables();
  } else {
    migrateTables();
  }

  return db;
}

function migrateTables() {
  try {
    const columns = db.prepare("PRAGMA table_info(exception_reasons)").all();
    const colNames = columns.map(c => c.name);
    if (!colNames.includes('resolve_remark')) {
      db.exec("ALTER TABLE exception_reasons ADD COLUMN resolve_remark TEXT");
      console.log('✅ exception_reasons 表新增 resolve_remark 字段');
    }
  } catch (err) {
    console.error('迁移表结构失败:', err.message);
  }
}

function createTables() {
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      queue_role TEXT,
      department TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_no TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      car_model TEXT NOT NULL,
      car_vin TEXT,
      car_price REAL,
      viewing_date DATETIME NOT NULL,
      viewing_location TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT '待派发',
      stage TEXT NOT NULL DEFAULT '看车预约',
      registrar_id INTEGER,
      auditor_id INTEGER,
      reviewer_id INTEGER,
      current_handler_id INTEGER,
      queue_owner_role TEXT,
      warning_level TEXT DEFAULT '正常',
      due_date DATETIME NOT NULL,
      is_overdue INTEGER DEFAULT 0,
      overdue_reason TEXT,
      customer_confirm_status TEXT DEFAULT '未确认',
      deal_followup_status TEXT DEFAULT '未开始',
      deal_result TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (registrar_id) REFERENCES users(id),
      FOREIGN KEY (auditor_id) REFERENCES users(id),
      FOREIGN KEY (reviewer_id) REFERENCES users(id),
      FOREIGN KEY (current_handler_id) REFERENCES users(id)
    );

    CREATE TABLE attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_id INTEGER NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_type TEXT,
      file_size INTEGER,
      upload_type TEXT NOT NULL,
      stage TEXT NOT NULL,
      uploaded_by INTEGER NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
      FOREIGN KEY (uploaded_by) REFERENCES users(id)
    );

    CREATE TABLE processing_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      from_stage TEXT,
      to_stage TEXT,
      operator_id INTEGER NOT NULL,
      operator_role TEXT NOT NULL,
      remark TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
      FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE audit_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_id INTEGER NOT NULL,
      note_content TEXT NOT NULL,
      note_type TEXT NOT NULL,
      created_by INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE exception_reasons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_id INTEGER NOT NULL,
      reason_type TEXT NOT NULL,
      reason_content TEXT NOT NULL,
      reported_by INTEGER NOT NULL,
      handler_id INTEGER,
      resolve_status TEXT DEFAULT '待处理',
      resolved_at DATETIME,
      resolve_remark TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
      FOREIGN KEY (reported_by) REFERENCES users(id),
      FOREIGN KEY (handler_id) REFERENCES users(id)
    );

    CREATE TABLE node_timeouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appointment_id INTEGER NOT NULL,
      stage TEXT NOT NULL,
      expected_time DATETIME NOT NULL,
      actual_time DATETIME,
      responsible_person_id INTEGER NOT NULL,
      is_timeout INTEGER DEFAULT 0,
      timeout_hours INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
      FOREIGN KEY (responsible_person_id) REFERENCES users(id)
    );

    CREATE INDEX idx_appointments_status ON appointments(status);
    CREATE INDEX idx_appointments_stage ON appointments(stage);
    CREATE INDEX idx_appointments_queue ON appointments(queue_owner_role);
    CREATE INDEX idx_appointments_warning ON appointments(warning_level);
    CREATE INDEX idx_appointments_due ON appointments(due_date);
    CREATE INDEX idx_attachments_appointment ON attachments(appointment_id);
    CREATE INDEX idx_records_appointment ON processing_records(appointment_id);
    CREATE INDEX idx_audit_appointment ON audit_notes(appointment_id);
    CREATE INDEX idx_exception_appointment ON exception_reasons(appointment_id);
    CREATE INDEX idx_timeout_appointment ON node_timeouts(appointment_id);
  `);

  console.log('✅ 数据库表创建完成');
}

function getDb() {
  if (!db) {
    init();
  }
  return db;
}

function run(sql, params = []) {
  const stmt = db.prepare(sql);
  return stmt.run(...params);
}

function get(sql, params = []) {
  const stmt = db.prepare(sql);
  return stmt.get(...params);
}

function all(sql, params = []) {
  const stmt = db.prepare(sql);
  return stmt.all(...params);
}

module.exports = {
  init,
  getDb,
  run,
  get,
  all
};
