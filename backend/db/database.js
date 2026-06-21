const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

let db = null;
let SQL = null;
let inTransaction = false;
const dbPath = path.join(__dirname, '..', 'cross_border.db');

async function initDatabase() {
  if (!SQL) {
    SQL = await initSqlJs();
  }

  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  const createTablesSql = `
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT UNIQUE NOT NULL,
      sku TEXT,
      product_name TEXT,
      quantity INTEGER DEFAULT 1,
      amount REAL DEFAULT 0,
      destination_country TEXT,
      tracking_no TEXT,
      status TEXT NOT NULL DEFAULT '待签收',
      record_type TEXT NOT NULL DEFAULT '正常',
      evidence TEXT,
      exception_reason TEXT,
      remark TEXT,
      created_by TEXT,
      created_by_id INTEGER,
      verified_by TEXT,
      verified_by_id INTEGER,
      reviewed_by TEXT,
      reviewed_by_id INTEGER,
      verified_at DATETIME,
      reviewed_at DATETIME,
      audit_status TEXT DEFAULT '待审计',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS operation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      order_no TEXT NOT NULL,
      operation_type TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      operator TEXT NOT NULL,
      operator_id INTEGER,
      operator_role TEXT NOT NULL,
      evidence TEXT,
      exception_reason TEXT,
      remark TEXT,
      operation_stage TEXT,
      ip_address TEXT,
      user_agent TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS appeals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      order_no TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT '待受理',
      reason TEXT NOT NULL,
      evidence TEXT,
      submitter TEXT NOT NULL,
      submitter_id INTEGER,
      handler TEXT,
      handler_id INTEGER,
      reject_reason TEXT,
      correction_content TEXT,
      resubmit_count INTEGER DEFAULT 0,
      audit_remark TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS appeal_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      appeal_id INTEGER NOT NULL,
      order_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      operator TEXT NOT NULL,
      operator_id INTEGER,
      operator_role TEXT NOT NULL,
      remark TEXT,
      ip_address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `;

  db.exec(createTablesSql);
  saveDatabase();
  return db;
}

function saveDatabase() {
  if (db && !inTransaction) {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
  }
}

function query(sql, params = []) {
  const stmt = db.prepare(sql);
  const results = [];
  stmt.bind(params);
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

function queryOne(sql, params = []) {
  const results = query(sql, params);
  return results.length > 0 ? results[0] : undefined;
}

function run(sql, params = []) {
  db.run(sql, params);

  const stmt = db.prepare('SELECT last_insert_rowid() as id, changes() as changes');
  stmt.step();
  const result = stmt.getAsObject();
  stmt.free();

  saveDatabase();

  return {
    lastInsertRowid: result.id,
    changes: result.changes
  };
}

function exec(sql) {
  db.exec(sql);
  saveDatabase();
}

function transaction(fn) {
  inTransaction = true;
  db.exec('BEGIN TRANSACTION');
  try {
    fn();
    db.exec('COMMIT');
    inTransaction = false;
    saveDatabase();
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch (rollbackErr) {
      // ignore rollback error
    }
    inTransaction = false;
    throw err;
  }
}

module.exports = {
  initDatabase,
  saveDatabase,
  query,
  queryOne,
  run,
  exec,
  transaction,
  getDb: () => db
};
