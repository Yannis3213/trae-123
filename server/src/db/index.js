import Database from 'better-sqlite3';
import { mkdirSync } from 'fs';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = new URL('../../data/requisition.db', import.meta.url).pathname;

let db = null;

export function getDb() {
  if (db) return db;
  mkdirSync(dirname(DB_PATH), { recursive: true });
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  initSchema(db);
  return db;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('收样员','检测工程师','实验室主任')),
      name TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reagent_name TEXT NOT NULL,
      reagent_spec TEXT NOT NULL,
      stock_quantity REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL,
      safety_check_required INTEGER NOT NULL DEFAULT 1,
      UNIQUE(reagent_name, reagent_spec)
    );

    CREATE TABLE IF NOT EXISTS requisitions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT UNIQUE NOT NULL,
      reagent_name TEXT NOT NULL,
      reagent_spec TEXT NOT NULL,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      purpose TEXT,
      applicant_id INTEGER NOT NULL REFERENCES users(id),
      responsible_person TEXT,
      priority TEXT NOT NULL DEFAULT '普通' CHECK(priority IN ('紧急','高','普通','低')),
      deadline TEXT,
      status TEXT NOT NULL DEFAULT '待提交' CHECK(status IN ('待提交','处理中','待复核','已退回','重新提交','已完成')),
      current_handler_id INTEGER REFERENCES users(id),
      exception_tag TEXT,
      return_reason TEXT,
      processing_result TEXT,
      safety_review_status TEXT DEFAULT '未复核' CHECK(safety_review_status IN ('未复核','复核通过','复核不通过')),
      safety_reviewer_id INTEGER REFERENCES users(id),
      safety_review_at TEXT,
      inventory_deducted INTEGER NOT NULL DEFAULT 0,
      inventory_deduct_at TEXT,
      attachment_ids TEXT DEFAULT '[]',
      audit_remark TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_id INTEGER NOT NULL REFERENCES requisitions(id) ON DELETE CASCADE,
      filename TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS audit_trails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_id INTEGER NOT NULL REFERENCES requisitions(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      operator_id INTEGER NOT NULL REFERENCES users(id),
      operator_name TEXT,
      remark TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS batch_imports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      total_count INTEGER NOT NULL,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT '处理中' CHECK(status IN ('处理中','已完成','部分成功','全部失败')),
      operator_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS batch_import_details (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id INTEGER NOT NULL REFERENCES batch_imports(id) ON DELETE CASCADE,
      requisition_id INTEGER REFERENCES requisitions(id),
      row_data TEXT NOT NULL,
      validation_result TEXT NOT NULL DEFAULT '待校验' CHECK(validation_result IN ('待校验','校验通过','校验失败')),
      error_message TEXT,
      status TEXT NOT NULL DEFAULT '待处理' CHECK(status IN ('待处理','已导入','导入失败'))
    );

    CREATE INDEX IF NOT EXISTS idx_requisitions_status ON requisitions(status);
    CREATE INDEX IF NOT EXISTS idx_requisitions_applicant ON requisitions(applicant_id);
    CREATE INDEX IF NOT EXISTS idx_requisitions_current_handler ON requisitions(current_handler_id);
    CREATE INDEX IF NOT EXISTS idx_audit_trails_requisition ON audit_trails(requisition_id);
    CREATE INDEX IF NOT EXISTS idx_batch_import_details_batch ON batch_import_details(batch_id);
  `);
}

export function seedDatabase(db) {
  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
  if (userCount > 0) return;

  const insertUser = db.prepare(
    'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)'
  );
  const users = [
    { username: 'collector1', password: '123456', role: '收样员', name: '张收样' },
    { username: 'engineer1', password: '123456', role: '检测工程师', name: '李检测' },
    { username: 'director1', password: '123456', role: '实验室主任', name: '王主任' }
  ];
  const userIds = {};
  for (const u of users) {
    const info = insertUser.run(u.username, u.password, u.role, u.name);
    userIds[u.username] = info.lastInsertRowid;
  }

  const insertInv = db.prepare(
    'INSERT INTO inventory (reagent_name, reagent_spec, stock_quantity, unit) VALUES (?, ?, ?, ?)'
  );
  const invItems = [
    ['盐酸', '500mL/瓶', 100, '瓶'],
    ['硫酸', '500mL/瓶', 50, '瓶'],
    ['氢氧化钠', '500g/瓶', 80, '瓶'],
    ['乙醇', '2.5L/瓶', 30, '瓶'],
    ['丙酮', '500mL/瓶', 45, '瓶']
  ];
  for (const item of invItems) {
    insertInv.run(...item);
  }

  const insertReq = db.prepare(`
    INSERT INTO requisitions (order_no, reagent_name, reagent_spec, quantity, unit, purpose, applicant_id, responsible_person, priority, status, current_handler_id, safety_review_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertReq.run('RQ-2026-0001', '盐酸', '500mL/瓶', 5, '瓶', '常规检测', userIds.collector1, '张收样', '普通', '待提交', null, '未复核');
  insertReq.run('RQ-2026-0002', '硫酸', '500mL/瓶', 3, '瓶', '成分分析', userIds.collector1, '李检测', '高', '处理中', userIds.engineer1, '未复核');
  insertReq.run('RQ-2026-0003', '氢氧化钠', '500g/瓶', 10, '瓶', 'pH调节', userIds.collector1, '李检测', '紧急', '待复核', userIds.engineer1, '未复核');
}
