const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

let db = null;
let SQL = null;
const dbPath = path.join(__dirname, '..', 'data', 'careplan.db');

async function initDb() {
  if (db) return db;

  SQL = await initSqlJs();

  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS care_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_no TEXT UNIQUE NOT NULL,
      resident_name TEXT NOT NULL,
      resident_gender TEXT,
      resident_age INTEGER,
      room_no TEXT,
      bed_no TEXT,
      admission_date TEXT,
      admission_assessment_id TEXT,
      nursing_level TEXT,
      primary_diagnosis TEXT,
      allergies TEXT,
      status TEXT NOT NULL DEFAULT 'pending_verification',
      fail_reason TEXT,
      created_by INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      verified_by INTEGER,
      verified_at DATETIME,
      reviewed_by INTEGER,
      reviewed_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS care_plan_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      care_plan_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      item_type TEXT,
      frequency TEXT,
      dosage TEXT,
      notes TEXT,
      status TEXT DEFAULT 'pending',
      fail_reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      care_plan_id INTEGER NOT NULL,
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      file_type TEXT,
      file_size INTEGER,
      uploaded_by INTEGER NOT NULL,
      uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      source TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_trails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      care_plan_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      status_from TEXT,
      status_to TEXT,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      reason TEXT,
      remark TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS appeals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      care_plan_id INTEGER NOT NULL,
      appeal_no TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'submitted',
      submitter_id INTEGER NOT NULL,
      submitter_name TEXT NOT NULL,
      appeal_reason TEXT NOT NULL,
      handler_id INTEGER,
      handler_name TEXT,
      handle_remark TEXT,
      correction_content TEXT,
      submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      handled_at DATETIME,
      resubmitted_at DATETIME
    );
  `);

  saveDb();
  return db;
}

function saveDb() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  const dataDir = path.dirname(dbPath);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.writeFileSync(dbPath, buffer);
}

function getDb() {
  if (!db) throw new Error('Database not initialized');
  return db;
}

function query(sql, params = []) {
  const database = getDb();
  const stmt = database.prepare(sql);
  stmt.bind(params);

  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();

  return results;
}

function queryOne(sql, params = []) {
  const rows = query(sql, params);
  return rows[0] || null;
}

function run(sql, params = []) {
  const database = getDb();
  const stmt = database.prepare(sql);
  stmt.bind(params);
  stmt.step();
  stmt.free();

  const idStmt = database.prepare('SELECT last_insert_rowid() as lastId');
  idStmt.step();
  const lastIdRow = idStmt.getAsObject();
  idStmt.free();

  const chStmt = database.prepare('SELECT changes() as changes');
  chStmt.step();
  const changesRow = chStmt.getAsObject();
  chStmt.free();

  saveDb();

  return {
    lastInsertRowid: lastIdRow ? lastIdRow.lastId : 0,
    changes: changesRow ? changesRow.changes : 0,
  };
}

function transaction(fn) {
  const database = getDb();
  database.run('BEGIN TRANSACTION');
  try {
    fn();
    database.run('COMMIT');
    saveDb();
  } catch (e) {
    database.run('ROLLBACK');
    throw e;
  }
}

module.exports = {
  initDb,
  getDb,
  saveDb,
  query,
  queryOne,
  run,
  transaction,
};
