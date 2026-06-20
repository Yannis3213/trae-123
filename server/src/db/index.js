const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, '..', '..', 'settlement.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run('PRAGMA journal_mode = WAL');
  db.run('PRAGMA foreign_keys = ON');
});

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

async function initDatabase() {
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS batch_imports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      file_name TEXT NOT NULL,
      total_count INTEGER DEFAULT 0,
      success_count INTEGER DEFAULT 0,
      fail_count INTEGER DEFAULT 0,
      imported_by INTEGER NOT NULL,
      imported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (imported_by) REFERENCES users(id)
    )`,
    `CREATE TABLE IF NOT EXISTS settlement_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      record_no TEXT UNIQUE NOT NULL,
      settlement_date TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      payer TEXT NOT NULL,
      bank TEXT NOT NULL,
      bank_reference_no TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      batch_id INTEGER,
      import_source_data TEXT,
      online_verified_data TEXT,
      has_difference INTEGER DEFAULT 0,
      ever_had_difference INTEGER DEFAULT 0,
      difference_fields TEXT,
      evidence_description TEXT,
      exception_reason TEXT,
      created_by INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      verified_by INTEGER,
      verified_at DATETIME,
      archived_by INTEGER,
      archived_at DATETIME,
      FOREIGN KEY (batch_id) REFERENCES batch_imports(id),
      FOREIGN KEY (created_by) REFERENCES users(id),
      FOREIGN KEY (verified_by) REFERENCES users(id),
      FOREIGN KEY (archived_by) REFERENCES users(id)
    )`,
    `CREATE TABLE IF NOT EXISTS audit_trails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      record_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      operator_id INTEGER NOT NULL,
      operator_name TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      remark TEXT,
      evidence TEXT,
      exception_reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (record_id) REFERENCES settlement_records(id),
      FOREIGN KEY (operator_id) REFERENCES users(id)
    )`,
    `CREATE TABLE IF NOT EXISTS corrections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      record_id INTEGER NOT NULL,
      correction_type TEXT NOT NULL,
      field_name TEXT,
      old_value TEXT,
      new_value TEXT,
      reason TEXT NOT NULL,
      operator_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (record_id) REFERENCES settlement_records(id),
      FOREIGN KEY (operator_id) REFERENCES users(id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_settlement_status ON settlement_records(status)`,
    `CREATE INDEX IF NOT EXISTS idx_settlement_batch ON settlement_records(batch_id)`,
    `CREATE INDEX IF NOT EXISTS idx_audit_record ON audit_trails(record_id)`,
    `CREATE INDEX IF NOT EXISTS idx_corrections_record ON corrections(record_id)`,
  ];

  for (const sql of statements) {
    await run(sql);
  }

  console.log('数据库初始化完成');
}

module.exports = { db, run, get, all, initDatabase };
