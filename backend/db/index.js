const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const DB_PATH = path.join(__dirname, '..', 'data', 'consultation.db');
let SQL = null;
let db = null;

function saveToDisk() {
  try {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
  } catch (e) {
    console.error('[DB] 保存到磁盘失败:', e.message);
  }
}

let saveTimer = null;
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(saveToDisk, 300);
}

class Statement {
  constructor(sql) {
    this.sql = sql;
  }
  _bindParams(params) {
    const arr = Array.isArray(params) ? params : (params ? [params] : []);
    return arr.map(v => {
      if (v === null || v === undefined) return null;
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v === 'object') return JSON.stringify(v);
      return v;
    });
  }
  run(...params) {
    const stmt = db.prepare(this.sql);
    try {
      const bound = this._bindParams(params);
      if (bound.length > 0) stmt.bind(bound);
      stmt.step();
    } finally {
      stmt.free();
    }
    scheduleSave();
    const changes = db.getRowsModified ? db.getRowsModified() : 0;
    const lastIdQuery = db.exec('SELECT last_insert_rowid() as id');
    const lastInsertRowid = lastIdQuery[0]?.values[0]?.[0] || 0;
    return { changes, lastInsertRowid };
  }
  get(...params) {
    const stmt = db.prepare(this.sql);
    try {
      const bound = this._bindParams(params);
      if (bound.length > 0) stmt.bind(bound);
      if (stmt.step()) {
        return stmt.getAsObject();
      }
      return undefined;
    } finally {
      stmt.free();
    }
  }
  all(...params) {
    const stmt = db.prepare(this.sql);
    const results = [];
    try {
      const bound = this._bindParams(params);
      if (bound.length > 0) stmt.bind(bound);
      while (stmt.step()) {
        results.push(stmt.getAsObject());
      }
      return results;
    } finally {
      stmt.free();
    }
  }
}

const dbWrapper = {
  prepare(sql) {
    return new Statement(sql);
  },
  exec(sql) {
    db.exec(sql);
    scheduleSave();
  },
  transaction(fn) {
    return function (...args) {
      dbWrapper.exec('BEGIN');
      try {
        const result = fn(...args);
        dbWrapper.exec('COMMIT');
        return result;
      } catch (e) {
        dbWrapper.exec('ROLLBACK');
        throw e;
      }
    };
  },
  pragma(statement) {
    const sql = typeof statement === 'string' ? `PRAGMA ${statement}` : null;
    if (sql) {
      try { db.exec(sql); } catch (e) {}
    }
    return null;
  }
};

async function initDB() {
  if (db) return dbWrapper;
  SQL = await initSqlJs();
  let fileBuffer = null;
  try {
    if (fs.existsSync(DB_PATH)) {
      fileBuffer = fs.readFileSync(DB_PATH);
      console.log('[DB] 从磁盘加载已有数据库');
    }
  } catch (e) {
    console.log('[DB] 未找到现有数据库，将新建');
  }
  db = fileBuffer ? new SQL.Database(fileBuffer) : new SQL.Database();
  try { db.run('PRAGMA journal_mode=WAL'); } catch (e) {}
  try { db.run('PRAGMA foreign_keys=ON'); } catch (e) {}
  process.on('exit', saveToDisk);
  process.on('SIGINT', () => { saveToDisk(); process.exit(0); });
  return dbWrapper;
}

module.exports = new Proxy(dbWrapper, {
  get(target, prop) {
    if (prop === 'initPromise' || prop === 'then') {
      return undefined;
    }
    return target[prop];
  }
});
module.exports.initDB = initDB;
