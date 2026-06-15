import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbDir = path.join(__dirname, '..', 'data');
const dbPath = path.join(dbDir, 'chc-sign.db');

if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

let SQL;
let rawDb;

function saveToDisk() {
  try {
    const data = rawDb.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
  } catch (e) {
    console.warn('写入 SQLite 文件失败:', e.message);
  }
}

let saveTimer = null;
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(saveToDisk, 300);
}

function bindParams(stmt, params) {
  if (params === undefined || params === null) return;
  if (Array.isArray(params)) stmt.bind(params);
  else if (typeof params === 'object') stmt.bind(params);
  else stmt.bind([params]);
}

function rowToObject(row, columns) {
  const obj = {};
  columns.forEach((col, i) => { obj[col] = row[i]; });
  return obj;
}

function makeStmt(sql) {
  const stmt = rawDb.prepare(sql);
  return {
    run(...params) {
      try {
        // better-sqlite3 风格：run(arg1, arg2) 或 run([arr]) 或 run(obj)
        let bindArgs;
        if (params.length === 1 && Array.isArray(params[0])) bindArgs = params[0];
        else if (params.length === 1 && typeof params[0] === 'object' && params[0] !== null) bindArgs = params[0];
        else bindArgs = params;
        bindParams(stmt, bindArgs);
        while (stmt.step()) { /* drain all rows */ }
      } finally {
        try { stmt.reset(); } catch (_) {}
      }
      scheduleSave();
      let lastInsertRowid = 0;
      try {
        const sel = rawDb.exec("SELECT last_insert_rowid() AS id");
        if (sel && sel[0]?.values?.[0]) lastInsertRowid = sel[0].values[0][0];
      } catch (_) {}
      return {
        changes: rawDb.getRowsModified ? rawDb.getRowsModified() || 0 : 0,
        lastInsertRowid,
      };
    },
    get(...params) {
      try {
        let bindArgs;
        if (params.length === 1 && Array.isArray(params[0])) bindArgs = params[0];
        else if (params.length === 1 && typeof params[0] === 'object' && params[0] !== null) bindArgs = params[0];
        else bindArgs = params;
        bindParams(stmt, bindArgs);
        const cols = stmt.getColumnNames();
        if (stmt.step()) {
          const row = stmt.getAsObject ? stmt.getAsObject() : rowToObject(stmt.get(), cols);
          const result = {};
          for (const k of Object.keys(row)) result[k] = row[k] === null ? null : row[k];
          return result;
        }
        return undefined;
      } finally {
        try { stmt.reset(); } catch (_) {}
      }
    },
    all(...params) {
      try {
        let bindArgs;
        if (params.length === 1 && Array.isArray(params[0])) bindArgs = params[0];
        else if (params.length === 1 && typeof params[0] === 'object' && params[0] !== null) bindArgs = params[0];
        else bindArgs = params;
        bindParams(stmt, bindArgs);
        const cols = stmt.getColumnNames();
        const results = [];
        while (stmt.step()) {
          const row = stmt.getAsObject ? stmt.getAsObject() : rowToObject(stmt.get(), cols);
          const result = {};
          for (const k of Object.keys(row)) result[k] = row[k] === null ? null : row[k];
          results.push(result);
        }
        return results;
      } finally {
        try { stmt.reset(); } catch (_) {}
      }
    },
    free() {
      try { stmt.free(); } catch (_) {}
    }
  };
}

export const db = {
  prepare(sql) { return makeStmt(sql); },
  exec(sqlStr) {
    rawDb.exec(sqlStr);
    scheduleSave();
  },
  pragma() { /* no-op */ },
  transaction(fn) {
    return function wrapped(...args) {
      rawDb.exec('BEGIN');
      try {
        const result = fn.apply(this, args);
        rawDb.exec('COMMIT');
        scheduleSave();
        return result;
      } catch (e) {
        rawDb.exec('ROLLBACK');
        throw e;
      }
    };
  },
  close() { saveToDisk(); try { rawDb.close(); } catch (_) {} },
};

async function initDatabase() {
  const wasmPath = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
  SQL = await initSqlJs({
    locateFile: file => path.join(path.dirname(wasmPath), file)
  });

  if (fs.existsSync(dbPath)) {
    try {
      const fileBuffer = fs.readFileSync(dbPath);
      rawDb = new SQL.Database(new Uint8Array(fileBuffer));
    } catch (e) {
      console.warn('读取已有数据库失败，将新建:', e.message);
      rawDb = new SQL.Database();
      saveToDisk();
    }
  } else {
    rawDb = new SQL.Database();
    saveToDisk();
  }

  // 周期性强制持久化
  setInterval(saveToDisk, 5000).unref();

  // 进程退出保存
  process.on('exit', saveToDisk);
  process.on('SIGINT', () => { saveToDisk(); process.exit(0); });
}

export const dbReady = initDatabase();
export default db;
