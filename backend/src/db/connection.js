import initSqlJs from 'sql.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DATA_DIR = join(__dirname, '..', '..', 'data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const DB_PATH = join(DATA_DIR, 'gas_meter.db');

let dbInstance = null;
let SQL = null;

function saveToDisk() {
  if (!dbInstance || !dbInstance.export) return;
  try {
    const data = dbInstance.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
  } catch (e) {
    console.warn('保存数据库文件失败:', e.message);
  }
}

let saveTimer = null;
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(saveToDisk, 300);
}

class StmtWrapper {
  constructor(stmt, db) {
    this._stmt = stmt;
    this._db = db;
  }
  run(...params) {
    this._stmt.run(params);
    scheduleSave();
    const info = this._db._db.exec('SELECT last_insert_rowid() as id, changes() as ch')[0];
    const row = info?.values[0] || [0, 0];
    return { lastInsertRowid: row[0], changes: row[1] };
  }
  get(...params) {
    this._stmt.bind(params);
    const result = this._stmt.step() ? this._stmt.getAsObject() : undefined;
    this._stmt.reset();
    return result;
  }
  all(...params) {
    this._stmt.bind(params);
    const rows = [];
    while (this._stmt.step()) {
      rows.push(this._stmt.getAsObject());
    }
    this._stmt.reset();
    return rows;
  }
}

class DbWrapper {
  constructor(sqlDb) {
    this._db = sqlDb;
  }
  prepare(sql) {
    const stmt = this._db.prepare(sql);
    return new StmtWrapper(stmt, this);
  }
  exec(sql) {
    this._db.run(sql);
    scheduleSave();
  }
  pragma(s) {
    const m = s.match(/^(\w+)\s*=\s*(.+)$/);
    if (m) return;
    try {
      this._db.run(`PRAGMA ${s}`);
    } catch (e) {}
  }
  export() { return this._db.export(); }
  close() { try { this._db.close(); } catch(e) {} }
}

export async function initDbEngine() {
  if (!SQL) SQL = await initSqlJs();
}

export async function getDb() {
  if (!dbInstance) {
    if (!SQL) await initDbEngine();
    let buffer = null;
    try {
      if (fs.existsSync(DB_PATH)) buffer = fs.readFileSync(DB_PATH);
    } catch (e) {}
    const raw = buffer ? new SQL.Database(buffer) : new SQL.Database();
    dbInstance = new DbWrapper(raw);
    const stmt = dbInstance._db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='users'");
    const hasTables = stmt.length > 0 && stmt[0].values.length > 0;
    if (!hasTables) {
      scheduleSave();
    }
  }
  return dbInstance;
}

export function getDbSync() {
  return dbInstance;
}

export function closeDb() {
  if (saveTimer) { clearTimeout(saveTimer); saveToDisk(); }
  if (dbInstance) { dbInstance.close(); dbInstance = null; }
}

process.on('SIGTERM', closeDb);
process.on('SIGINT', closeDb);
process.on('exit', () => { if (dbInstance) saveToDisk(); });
