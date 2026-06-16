import initSqlJs, { Database } from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, '../../data/clinic.db');
const dataDir = path.join(__dirname, '../../data');

let db: Database | null = null;
let SQL: any = null;

export async function getDb(): Promise<Database> {
  if (!db) {
    if (!SQL) {
      SQL = await initSqlJs({
        locateFile: (file: string) => {
          const wasmPath = path.join(__dirname, '../../node_modules/sql.js/dist', file);
          if (fs.existsSync(wasmPath)) {
            return wasmPath;
          }
          return file;
        },
      });
    }

    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    if (fs.existsSync(dbPath)) {
      const buffer = fs.readFileSync(dbPath);
      db = new SQL.Database(buffer);
    } else {
      db = new SQL.Database();
    }
  }
  return db!;
}

export async function saveDb() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.writeFileSync(dbPath, buffer);
}

export async function initDb() {
  const database = await getDb();

  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('optometrist', 'doctor', 'supervisor')),
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_code TEXT UNIQUE NOT NULL,
      item_name TEXT NOT NULL,
      specification TEXT NOT NULL,
      unit TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS requisitions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_no TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      current_handler TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      due_date DATE,
      import_source TEXT,
      import_batch_no TEXT,
      import_data TEXT,
      remark TEXT,
      is_overdue INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS requisition_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_id INTEGER NOT NULL,
      item_code TEXT NOT NULL,
      item_name TEXT NOT NULL,
      specification TEXT NOT NULL,
      unit TEXT NOT NULL,
      requested_qty INTEGER NOT NULL,
      approved_qty INTEGER,
      inventory_before INTEGER,
      inventory_after INTEGER,
      diff_fields TEXT,
      remark TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      operator_id INTEGER NOT NULL,
      operator_name TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      version INTEGER,
      remark TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS import_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      import_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      imported_by INTEGER NOT NULL,
      total_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      file_name TEXT,
      raw_data TEXT
    );
  `);

  try {
    database.exec('CREATE INDEX IF NOT EXISTS idx_requisitions_status ON requisitions(status)');
    database.exec('CREATE INDEX IF NOT EXISTS idx_requisitions_current_handler ON requisitions(current_handler)');
    database.exec('CREATE INDEX IF NOT EXISTS idx_requisition_items_requisition_id ON requisition_items(requisition_id)');
    database.exec('CREATE INDEX IF NOT EXISTS idx_audit_logs_requisition_id ON audit_logs(requisition_id)');
  } catch (e) {
    // ignore index creation errors
  }

  await saveDb();
  return database;
}

export async function runQuery(sql: string, params: any[] = []): Promise<any> {
  const database = await getDb();
  const stmt = database.prepare(sql);
  stmt.bind(params);
  const result = stmt.getAsObject();
  stmt.free();
  await saveDb();
  return result;
}

export async function runExec(sql: string, params: any[] = []): Promise<{ lastInsertRowid: number; changes: number }> {
  const database = await getDb();
  const stmt = database.prepare(sql);
  stmt.bind(params);
  stmt.step();
  stmt.free();
  const lastId = database.exec('SELECT last_insert_rowid() as id')[0]?.values?.[0]?.[0] || 0;
  const changes = database.exec('SELECT changes() as c')[0]?.values?.[0]?.[0] || 0;
  await saveDb();
  return { lastInsertRowid: lastId, changes };
}

export async function queryAll(sql: string, params: any[] = []): Promise<any[]> {
  const database = await getDb();
  const stmt = database.prepare(sql);
  stmt.bind(params);
  const results: any[] = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

export async function queryOne(sql: string, params: any[] = []): Promise<any | null> {
  const results = await queryAll(sql, params);
  return results.length > 0 ? results[0] : null;
}
