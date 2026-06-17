const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'data', 'app.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS plan_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      business_line TEXT NOT NULL,
      amount REAL DEFAULT 0,
      budget REAL DEFAULT 0,
      spent REAL DEFAULT 0,
      status TEXT NOT NULL DEFAULT '待接单',
      current_handler_id INTEGER,
      next_handler_id INTEGER,
      shop_owner_id INTEGER,
      warehouse_owner_id INTEGER,
      operator_id INTEGER,
      register_id INTEGER,
      evidence_status TEXT DEFAULT '待提交',
      abnormal_reason TEXT,
      deadline TEXT,
      warning_level TEXT DEFAULT '正常',
      is_overdue INTEGER DEFAULT 0,
      is_returned INTEGER DEFAULT 0,
      return_reason TEXT,
      conflict_note TEXT,
      attachment_count INTEGER DEFAULT 0,
      remark TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (current_handler_id) REFERENCES users(id),
      FOREIGN KEY (next_handler_id) REFERENCES users(id),
      FOREIGN KEY (shop_owner_id) REFERENCES users(id),
      FOREIGN KEY (warehouse_owner_id) REFERENCES users(id),
      FOREIGN KEY (operator_id) REFERENCES users(id),
      FOREIGN KEY (register_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS order_tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      operator_id INTEGER,
      operator_name TEXT,
      operator_role TEXT,
      remark TEXT,
      evidence TEXT,
      abnormal_reason TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES plan_orders(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT,
      file_size INTEGER,
      file_type TEXT,
      uploaded_by INTEGER,
      uploaded_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES plan_orders(id)
    );

    CREATE TABLE IF NOT EXISTS monthly_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER UNIQUE NOT NULL,
      responsible_id INTEGER,
      responsible_name TEXT,
      deadline TEXT,
      warning_level TEXT DEFAULT '正常',
      status TEXT DEFAULT '待接单',
      queue_month TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES plan_orders(id),
      FOREIGN KEY (responsible_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_trails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER,
      user_id INTEGER,
      user_name TEXT,
      user_role TEXT,
      action TEXT NOT NULL,
      old_value TEXT,
      new_value TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS batch_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      operator_id INTEGER,
      operator_name TEXT,
      total_count INTEGER DEFAULT 0,
      success_count INTEGER DEFAULT 0,
      fail_count INTEGER DEFAULT 0,
      fail_details TEXT,
      action_type TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
  `);
}

function getDb() {
  return db;
}

module.exports = { initTables, getDb };
