const initSqlJs = require("sql.js");
const path = require("path");
const fs = require("fs");

const DATA_DIR = path.join(__dirname, "..", "..", "data");
const DB_PATH = path.join(DATA_DIR, "renewal.db");

let _db = null;
let _saveTimer = null;

function colsFromResult(result) {
  if (!result || result.length === 0) return [];
  return result[0].columns;
}

function rowsFromResult(result) {
  if (!result || result.length === 0) return [];
  const columns = result[0].columns;
  return result[0].values.map((vals) => {
    const obj = {};
    columns.forEach((col, i) => { obj[col] = vals[i]; });
    return obj;
  });
}

async function getDb() {
  if (_db) return _db;

  const SQL = await initSqlJs();
  let existingData = null;
  if (fs.existsSync(DB_PATH)) {
    existingData = fs.readFileSync(DB_PATH);
  }

  _db = existingData ? new SQL.Database(existingData) : new SQL.Database();

  _db._originalRun = _db.run.bind(_db);
  _db.run = function (...args) {
    const result = _db._originalRun(...args);
    scheduleSave();
    return result;
  };

  return _db;
}

function scheduleSave() {
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => {
    saveDb();
  }, 500);
}

function saveDb() {
  if (!_db) return;
  try {
    const data = _db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
  } catch (err) {
    console.error("Failed to save database:", err);
  }
}

function all(sql, params) {
  if (!_db) throw new Error("Database not initialized");
  const result = _db.exec(sql, params || []);
  return rowsFromResult(result);
}

function get(sql, params) {
  const rows = all(sql, params);
  return rows.length > 0 ? rows[0] : undefined;
}

function run(sql, params) {
  if (!_db) throw new Error("Database not initialized");
  _db.run(sql, params || []);
  scheduleSave();
  return { lastInsertRowid: _db.exec("SELECT last_insert_rowid() as id")[0]?.values[0]?.[0] };
}

module.exports = { getDb, all, get, run, saveDb, rowsFromResult, colsFromResult };
