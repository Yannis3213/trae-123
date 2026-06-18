const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'decoration_orders.db');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

let _db = null;
let _SQL = null;
let _initPromise = null;

function createStatement(db, sql) {
  return {
    run(...params) {
      const stmt = db.prepare(sql);
      try {
        if (params.length === 1 && Array.isArray(params[0])) {
          stmt.bind(params[0]);
        } else if (params.length === 1 && typeof params[0] === 'object' && params[0] !== null) {
          stmt.bindAsObject(params[0]);
        } else if (params.length > 0) {
          stmt.bind(params);
        }
        stmt.step();
        const lastIdRow = db.exec('SELECT last_insert_rowid() AS id');
        const changesRow = db.exec('SELECT changes() AS c');
        stmt.free();
        return {
          lastInsertRowid: lastIdRow.length && lastIdRow[0].values.length ? lastIdRow[0].values[0][0] : 0,
          changes: changesRow.length && changesRow[0].values.length ? changesRow[0].values[0][0] : 0,
        };
      } catch (e) {
        try { stmt.free(); } catch (_) {}
        throw e;
      }
    },
    get(...params) {
      const stmt = db.prepare(sql);
      try {
        if (params.length === 1 && Array.isArray(params[0])) {
          stmt.bind(params[0]);
        } else if (params.length === 1 && typeof params[0] === 'object' && params[0] !== null) {
          stmt.bindAsObject(params[0]);
        } else if (params.length > 0) {
          stmt.bind(params);
        }
        if (stmt.step()) {
          const cols = stmt.getColumnNames();
          const vals = stmt.get();
          const row = {};
          cols.forEach((c, i) => { row[c] = vals[i]; });
          stmt.free();
          return row;
        }
        stmt.free();
        return undefined;
      } catch (e) {
        try { stmt.free(); } catch (_) {}
        throw e;
      }
    },
    all(...params) {
      const stmt = db.prepare(sql);
      try {
        if (params.length === 1 && Array.isArray(params[0])) {
          stmt.bind(params[0]);
        } else if (params.length === 1 && typeof params[0] === 'object' && params[0] !== null) {
          stmt.bindAsObject(params[0]);
        } else if (params.length > 0) {
          stmt.bind(params);
        }
        const results = [];
        const cols = stmt.getColumnNames();
        while (stmt.step()) {
          const vals = stmt.get();
          const row = {};
          cols.forEach((c, i) => { row[c] = vals[i]; });
          results.push(row);
        }
        stmt.free();
        return results;
      } catch (e) {
        try { stmt.free(); } catch (_) {}
        throw e;
      }
    },
  };
}

function wrapDatabase(db) {
  return {
    prepare(sql) {
      return createStatement(db, sql);
    },
    exec(sql) {
      return db.exec(sql);
    },
    run(sql, ...params) {
      return createStatement(db, sql).run(...params);
    },
    pragma(sql) {
      db.run('PRAGMA ' + sql);
    },
    transaction(fn) {
      return function (...args) {
        db.run('BEGIN');
        try {
          const result = fn.apply(null, args);
          db.run('COMMIT');
          return result;
        } catch (e) {
          db.run('ROLLBACK');
          throw e;
        }
      };
    },
    close() {
      saveToDisk();
      db.close();
    },
    _raw: db,
  };
}

function saveToDisk() {
  if (!_db || !_SQL) return;
  try {
    const data = _db._raw.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
  } catch (e) {
    console.error('Persist DB failed:', e.message);
  }
}

async function initDatabase() {
  if (_db) return _db;
  if (_initPromise) return _initPromise;

  _initPromise = (async () => {
    const SQL = await initSqlJs();
    _SQL = SQL;
    let dbInstance;
    if (fs.existsSync(DB_PATH)) {
      const fileBuffer = fs.readFileSync(DB_PATH);
      dbInstance = new SQL.Database(fileBuffer);
    } else {
      dbInstance = new SQL.Database();
    }
    dbInstance.run('PRAGMA journal_mode = MEMORY');
    dbInstance.run('PRAGMA foreign_keys = ON');
    _db = wrapDatabase(dbInstance);

    setInterval(() => {
      try { saveToDisk(); } catch (e) { console.error('Persist DB failed:', e.message); }
    }, 2000);

    process.on('SIGINT', () => {
      try { saveToDisk(); } catch (_) {}
      process.exit(0);
    });
    process.on('SIGTERM', () => {
      try { saveToDisk(); } catch (_) {}
      process.exit(0);
    });

    return _db;
  })();

  return _initPromise;
}

const dbProxy = {
  prepare(sql) { if (!_db) throw new Error('Database not initialized'); return _db.prepare(sql); },
  get(...args) { if (!_db) throw new Error('Database not initialized'); return _db.get(...args); },
  all(...args) { if (!_db) throw new Error('Database not initialized'); return _db.all(...args); },
  run(...args) { if (!_db) throw new Error('Database not initialized'); return _db.run(...args); },
  exec(sql) { if (!_db) throw new Error('Database not initialized'); return _db.exec(sql); },
  pragma(sql) { if (!_db) throw new Error('Database not initialized'); return _db.pragma(sql); },
  transaction(fn) { if (!_db) throw new Error('Database not initialized'); return _db.transaction(fn); },
  close() { if (!_db) throw new Error('Database not initialized'); return _db.close(); },
};

module.exports = dbProxy;
module.exports.initDatabase = initDatabase;
module.exports.saveToDisk = saveToDisk;
module.exports.ready = () => _initPromise || initDatabase();
