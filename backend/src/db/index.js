const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

let dbPromise = null;

async function getDB() {
  if (dbPromise) return dbPromise;

  dbPromise = (async () => {
    const SQL = await initSqlJs();
    const dbPath = path.join(__dirname, '../../data/requisition.db');
    const dataDir = path.dirname(dbPath);

    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    let db;
    if (fs.existsSync(dbPath)) {
      const fileBuffer = fs.readFileSync(dbPath);
      db = new SQL.Database(fileBuffer);
    } else {
      db = new SQL.Database();
    }

    db.query = function(sql, params = []) {
      const stmt = this.prepare(sql);
      stmt.bind(params);
      const results = [];
      while (stmt.step()) {
        results.push(stmt.getAsObject());
      }
      stmt.free();
      return results;
    };

    db.queryOne = function(sql, params = []) {
      const rows = this.query(sql, params);
      return rows.length > 0 ? rows[0] : null;
    };

    db.execute = function(sql, params = []) {
      const stmt = this.prepare(sql);
      stmt.bind(params);
      stmt.step();
      stmt.free();

      const idResult = this.exec('SELECT last_insert_rowid() as id');
      const lastInsertRowid = idResult[0]?.values[0]?.[0] || 0;

      const changesResult = this.exec('SELECT changes() as changes');
      const changes = changesResult[0]?.values[0]?.[0] || 0;

      scheduleSave();
      return { lastInsertRowid, changes };
    };

    db.execSQL = function(sql) {
      this.run(sql);
      scheduleSave();
    };

    return db;
  })();

  return dbPromise;
}

let saveTimer = null;

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveDatabase();
    saveTimer = null;
  }, 2000);
}

async function saveDatabase() {
  try {
    const db = await dbPromise;
    if (!db) return;
    const data = db.export();
    const dbPath = path.join(__dirname, '../../data/requisition.db');
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
  } catch (err) {
    console.error('保存数据库失败:', err);
  }
}

setInterval(async () => {
  if (dbPromise) {
    await saveDatabase();
  }
}, 60000);

process.on('SIGINT', async () => {
  if (dbPromise) {
    await saveDatabase();
  }
  process.exit(0);
});

module.exports = { getDB, saveDatabase };
