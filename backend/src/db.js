const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

const DB_PATH = path.join(DB_DIR, 'voucher.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('社区专干', '街道科员', '分管领导')),
      community TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS volunteer_activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      activity_date TEXT NOT NULL,
      location TEXT,
      organizer TEXT,
      status TEXT NOT NULL DEFAULT '招募中' CHECK(status IN ('招募中', '进行中', '已结束')),
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS registration_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL,
      volunteer_name TEXT NOT NULL,
      volunteer_phone TEXT,
      status TEXT NOT NULL DEFAULT '待审核' CHECK(status IN ('待审核', '已通过', '已拒绝')),
      review_remark TEXT,
      reviewed_by INTEGER,
      reviewed_at TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (activity_id) REFERENCES volunteer_activities(id),
      FOREIGN KEY (reviewed_by) REFERENCES users(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS volunteer_service_vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL,
      registration_id INTEGER,
      volunteer_name TEXT NOT NULL,
      volunteer_id_number TEXT NOT NULL,
      service_hours REAL NOT NULL,
      service_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT '待确认' CHECK(status IN ('待确认', '异常', '已补正', '已办理', '已复核', '已退回')),
      exception_reason TEXT,
      correction_note TEXT,
      corrected_by INTEGER,
      corrected_at TEXT,
      processed_by INTEGER,
      processed_at TEXT,
      reviewed_by INTEGER,
      reviewed_at TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (activity_id) REFERENCES volunteer_activities(id),
      FOREIGN KEY (registration_id) REFERENCES registration_reviews(id),
      FOREIGN KEY (corrected_by) REFERENCES users(id),
      FOREIGN KEY (processed_by) REFERENCES users(id),
      FOREIGN KEY (reviewed_by) REFERENCES users(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS voucher_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voucher_id INTEGER NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_type TEXT,
      file_size INTEGER,
      uploaded_by INTEGER,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (voucher_id) REFERENCES volunteer_service_vouchers(id),
      FOREIGN KEY (uploaded_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS voucher_audit_trail (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voucher_id INTEGER,
      batch_id TEXT,
      action TEXT NOT NULL,
      old_status TEXT,
      new_status TEXT,
      operator_id INTEGER,
      operator_name TEXT,
      operator_role TEXT,
      remark TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (voucher_id) REFERENCES volunteer_service_vouchers(id),
      FOREIGN KEY (batch_id) REFERENCES batch_import_records(batch_id),
      FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS batch_import_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id TEXT UNIQUE NOT NULL,
      file_name TEXT,
      total_count INTEGER DEFAULT 0,
      success_count INTEGER DEFAULT 0,
      fail_count INTEGER DEFAULT 0,
      conflict_count INTEGER DEFAULT 0,
      overwrite_count INTEGER DEFAULT 0,
      new_count INTEGER DEFAULT 0,
      status TEXT NOT NULL DEFAULT '处理中' CHECK(status IN ('处理中', '已完成', '部分成功', '失败')),
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS batch_import_details (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id TEXT NOT NULL,
      row_number INTEGER,
      voucher_data TEXT,
      volunteer_name TEXT,
      volunteer_id_number TEXT,
      import_type TEXT CHECK(import_type IN ('新增', '覆盖', '冲突')),
      status TEXT NOT NULL DEFAULT '待重试' CHECK(status IN ('成功', '失败', '待重试')),
      failure_reason TEXT,
      retry_count INTEGER DEFAULT 0,
      last_retry_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (batch_id) REFERENCES batch_import_records(batch_id)
    );
  `);
}

module.exports = { db, initTables };
