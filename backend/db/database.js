const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'defects.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL,
      real_name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS defect_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      defect_no TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      severity TEXT NOT NULL,
      module TEXT,
      status TEXT NOT NULL,
      current_handler TEXT NOT NULL,
      version INTEGER DEFAULT 1,
      submitter TEXT NOT NULL,
      submit_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      due_date DATE,
      responsible_person TEXT,
      warning_level TEXT DEFAULT 'normal',
      audit_remark TEXT,
      archive_handler TEXT,
      archive_time DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS audit_trails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      defect_order_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      old_status TEXT,
      new_status TEXT,
      operator TEXT NOT NULL,
      remark TEXT,
      version INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (defect_order_id) REFERENCES defect_orders(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_defect_status ON defect_orders(status);
    CREATE INDEX IF NOT EXISTS idx_defect_handler ON defect_orders(current_handler);
    CREATE INDEX IF NOT EXISTS idx_audit_defect ON audit_trails(defect_order_id);
  `);
}

initSchema();

module.exports = db;
