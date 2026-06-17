import db from './db.js';

const initTables = () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      phone TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS approval_forms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      form_no TEXT UNIQUE NOT NULL,
      exhibition_name TEXT NOT NULL,
      booth_no TEXT NOT NULL,
      exhibitor_name TEXT NOT NULL,
      contact_person TEXT,
      contact_phone TEXT,
      build_area REAL,
      build_start_date TEXT,
      build_end_date TEXT,
      deadline TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      urgency_level TEXT DEFAULT 'normal',
      remark TEXT,
      supplement_reason TEXT,
      responsible_person TEXT,
      current_handler TEXT,
      created_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      reviewed_at TEXT,
      archived_at TEXT,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS build_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      approval_id INTEGER NOT NULL UNIQUE,
      company_license TEXT,
      build_qualification TEXT,
      worker_list TEXT,
      insurance_certificate TEXT,
      safety_commitment TEXT,
      submit_status TEXT DEFAULT 'pending',
      submit_remark TEXT,
      submitted_by INTEGER,
      submitted_at TEXT,
      reviewed_by INTEGER,
      reviewed_at TEXT,
      review_status TEXT DEFAULT 'pending',
      review_remark TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (approval_id) REFERENCES approval_forms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS drawing_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      approval_id INTEGER NOT NULL UNIQUE,
      layout_drawing TEXT,
      structure_drawing TEXT,
      electrical_drawing TEXT,
      fire_safety_drawing TEXT,
      submit_status TEXT DEFAULT 'pending',
      submit_remark TEXT,
      submitted_by INTEGER,
      submitted_at TEXT,
      reviewed_by INTEGER,
      reviewed_at TEXT,
      review_status TEXT DEFAULT 'pending',
      review_remark TEXT,
      reviewer_suggestion TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (approval_id) REFERENCES approval_forms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS entry_releases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      approval_id INTEGER NOT NULL UNIQUE,
      worker_count INTEGER,
      vehicle_info TEXT,
      equipment_list TEXT,
      expected_entry_time TEXT,
      safety_training TEXT,
      emergency_contact TEXT,
      submit_status TEXT DEFAULT 'pending',
      submit_remark TEXT,
      submitted_by INTEGER,
      submitted_at TEXT,
      reviewed_by INTEGER,
      reviewed_at TEXT,
      review_status TEXT DEFAULT 'pending',
      review_remark TEXT,
      pass_no TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (approval_id) REFERENCES approval_forms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      approval_id INTEGER,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      action TEXT NOT NULL,
      module TEXT NOT NULL,
      old_status TEXT,
      new_status TEXT,
      remark TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (approval_id) REFERENCES approval_forms(id) ON DELETE SET NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_approval_status ON approval_forms(status);
    CREATE INDEX IF NOT EXISTS idx_approval_deadline ON approval_forms(deadline);
    CREATE INDEX IF NOT EXISTS idx_audit_approval ON audit_logs(approval_id);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
  `);

  console.log('数据库表初始化完成');
};

initTables();
