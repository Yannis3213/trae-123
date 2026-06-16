const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const DB_DIR = path.join(__dirname, '..', '..', 'data');
const DB_PATH = path.join(DB_DIR, 'complaint.db');

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

let SQL = null;
let db = null;

async function ensureSQL() {
  if (!SQL) {
    SQL = await initSqlJs();
  }
  return SQL;
}

function saveToDisk() {
  try {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
  } catch (e) {
    console.error('保存数据库失败:', e.message);
  }
}

let saveTimer = null;
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(saveToDisk, 500);
}

async function initDB() {
  await ensureSQL();
  let fileBuffer = null;
  try {
    if (fs.existsSync(DB_PATH)) {
      fileBuffer = fs.readFileSync(DB_PATH);
    }
  } catch (e) {
    console.warn('读取现有数据库文件失败，将创建新库', e.message);
  }
  db = new SQL.Database(fileBuffer);

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('registrar', 'supervisor', 'reviewer')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_no TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      complaint_type TEXT NOT NULL,
      product_name TEXT NOT NULL,
      purchase_date TEXT NOT NULL,
      complaint_content TEXT NOT NULL,
      amount REAL DEFAULT 0,
      status TEXT NOT NULL DEFAULT '待分派' CHECK(status IN ('待分派', '已转办', '已回访')),
      evidence_count INTEGER DEFAULT 0,
      has_evidence INTEGER DEFAULT 0,
      is_overdue INTEGER DEFAULT 0,
      is_returned INTEGER DEFAULT 0,
      return_reason TEXT,
      exception_reason TEXT,
      assigned_to TEXT,
      registrar_id INTEGER,
      supervisor_id INTEGER,
      reviewer_id INTEGER,
      register_time DATETIME,
      verify_time DATETIME,
      archive_time DATETIME,
      deadline DATETIME,
      remark TEXT,
      batch_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS audit_trails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_id INTEGER NOT NULL,
      user_id INTEGER,
      username TEXT,
      action TEXT NOT NULL,
      old_status TEXT,
      new_status TEXT,
      detail TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS batch_imports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      filename TEXT NOT NULL,
      total_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      imported_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS batch_import_details (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id INTEGER NOT NULL,
      row_number INTEGER NOT NULL,
      success INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      complaint_id INTEGER,
      raw_data TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
    CREATE INDEX IF NOT EXISTS idx_complaints_batch ON complaints(batch_id);
    CREATE INDEX IF NOT EXISTS idx_audit_complaint ON audit_trails(complaint_id);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_trails(created_at);
  `);

  saveToDisk();
  return db;
}

function rowsToObjects(results) {
  if (!results || results.length === 0) return [];
  const [columns, values] = results;
  if (!values || values.length === 0) return [];
  return values.map(row => {
    const obj = {};
    columns.forEach((col, i) => { obj[col] = row[i]; });
    return obj;
  });
}

function stmtToObjects(sql, params) {
  const res = db.exec(sql, params ? [].concat(...Object.entries(params).map(([k, v]) => [k, v])) : undefined);
  if (!res || res.length === 0) return [];
  return rowsToObjects([res[0].columns, res[0].values]);
}

function prepareDB(sql) {
  return {
    get(...args) {
      const params = Array.isArray(args[0]) || typeof args[0] === 'object' ? args[0] : args;
      const paramList = normalizeParams(params);
      const res = db.exec(sql, paramList);
      if (!res || res.length === 0) return undefined;
      const { columns, values } = res[0];
      if (!values || values.length === 0) return undefined;
      const obj = {};
      columns.forEach((col, i) => { obj[col] = values[0][i]; });
      return obj;
    },
    all(...args) {
      const params = Array.isArray(args[0]) || typeof args[0] === 'object' && args[0] !== null && !Buffer.isBuffer(args[0]) ? args[0] : args;
      const paramList = normalizeParams(params);
      const res = db.exec(sql, paramList);
      if (!res || res.length === 0) return [];
      return rowsToObjects([res[0].columns, res[0].values]);
    },
    run(...args) {
      const params = Array.isArray(args[0]) || typeof args[0] === 'object' && args[0] !== null && !Buffer.isBuffer(args[0]) ? args[0] : args;
      const paramList = normalizeParams(params);
      db.run(sql, paramList);
      scheduleSave();
      const lastId = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
      const changes = db.exec('SELECT changes() as c')[0].values[0][0];
      return { lastInsertRowid: lastId, changes };
    }
  };
}

function normalizeParams(p) {
  if (p === undefined || p === null) return undefined;
  if (Array.isArray(p)) return p;
  if (typeof p === 'object') {
    const arr = [];
    Object.values(p).forEach(v => arr.push(normalizeValue(v)));
    return arr;
  }
  return [p];
}

function normalizeValue(v) {
  if (v === undefined || v === null) return null;
  if (Buffer.isBuffer(v)) return v;
  if (typeof v === 'object') return JSON.stringify(v);
  return v;
}

async function initSchema() {
  await initDB();
}

function getDB() {
  return {
    prepare: (sql) => prepareDB(sql),
    exec: (sql) => { db.exec(sql); scheduleSave(); },
    pragma: () => {},
    _raw: () => db,
    _save: saveToDisk
  };
}

process.on('SIGINT', () => { saveToDisk(); process.exit(0); });
process.on('SIGTERM', () => { saveToDisk(); process.exit(0); });
process.on('exit', () => { if (db) saveToDisk(); });

module.exports = { initSchema, getDB };
