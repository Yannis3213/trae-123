import { Global, Module } from '@nestjs/common';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';

const DB_PATH = path.resolve(__dirname, '../../data/database.sqlite');

function getDb(): Database.Database {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}

function createTables(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer_manager', 'transaction_specialist', 'risk_manager'))
    );

    CREATE TABLE IF NOT EXISTS declarations (
      id TEXT PRIMARY KEY,
      serial_no TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','transferred','processing','reviewed','archived','returned')),
      overdue_level TEXT NOT NULL DEFAULT 'normal' CHECK(overdue_level IN ('normal','approaching','overdue')),
      deadline TEXT NOT NULL,
      creator_id TEXT NOT NULL REFERENCES users(id),
      assignee_id TEXT REFERENCES users(id),
      version INTEGER NOT NULL DEFAULT 1,
      required_attachments TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      declaration_id TEXT NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      category TEXT NOT NULL,
      uploaded_by TEXT NOT NULL REFERENCES users(id),
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS process_records (
      id TEXT PRIMARY KEY,
      declaration_id TEXT NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      operator_id TEXT NOT NULL REFERENCES users(id),
      action TEXT NOT NULL,
      remark TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id TEXT PRIMARY KEY,
      declaration_id TEXT NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      author_id TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS exception_reasons (
      id TEXT PRIMARY KEY,
      declaration_id TEXT NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('missing_attachment','curve_check_failed','timeout','status_conflict','review_return','processing_return','other')),
      recorded_by TEXT NOT NULL REFERENCES users(id),
      recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function seedData(db: Database.Database) {
  const userCount = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as any).cnt;
  if (userCount > 0) return;

  const insertUser = db.prepare(
    'INSERT INTO users (id, username, password, display_name, role) VALUES (?, ?, ?, ?, ?)'
  );

  const cm1Id = uuidv4();
  const ts1Id = uuidv4();
  const rm1Id = uuidv4();

  insertUser.run(cm1Id, 'customer_manager1', 'password123', '客户经理-张三', 'customer_manager');
  insertUser.run(ts1Id, 'transaction_specialist1', 'password123', '交易专员-李四', 'transaction_specialist');
  insertUser.run(rm1Id, 'risk_manager1', 'password123', '风控经理-王五', 'risk_manager');

  const now = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');

  function addDays(d: Date, days: number): Date {
    const r = new Date(d);
    r.setDate(r.getDate() + days);
    return r;
  }

  const insertDecl = db.prepare(
    `INSERT INTO declarations (id, serial_no, title, type, status, overdue_level, deadline, creator_id, assignee_id, version, required_attachments)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const decl1Id = uuidv4();
  const decl2Id = uuidv4();
  const decl3Id = uuidv4();
  const decl4Id = uuidv4();
  const decl5Id = uuidv4();
  const decl6Id = uuidv4();
  const decl7Id = uuidv4();
  const decl8Id = uuidv4();

  insertDecl.run(decl1Id, 'DJ-2026-001', '6月购电交易申报', '购电', 'pending', 'normal', fmt(addDays(now, 7)), cm1Id, null, 1, JSON.stringify(['合同附件', '曲线附件']));
  insertDecl.run(decl2Id, 'DJ-2026-002', '6月售电交易申报', '售电', 'pending', 'approaching', fmt(addDays(now, 2)), cm1Id, null, 1, JSON.stringify(['合同附件', '报价附件']));
  insertDecl.run(decl3Id, 'DJ-2026-003', '5月结算调整申报', '结算调整', 'transferred', 'normal', fmt(addDays(now, 5)), cm1Id, ts1Id, 1, JSON.stringify(['结算附件']));
  insertDecl.run(decl4Id, 'DJ-2026-004', '6月曲线校验申报', '曲线校验', 'processing', 'normal', fmt(addDays(now, 4)), cm1Id, ts1Id, 1, JSON.stringify(['曲线附件', '校验报告']));
  insertDecl.run(decl5Id, 'DJ-2026-005', '4月逾期售电申报', '售电', 'processing', 'overdue', fmt(addDays(now, -3)), cm1Id, ts1Id, 1, JSON.stringify(['合同附件', '曲线附件']));
  insertDecl.run(decl6Id, 'DJ-2026-006', '5月复核申报', '购电', 'reviewed', 'approaching', fmt(addDays(now, 1)), cm1Id, ts1Id, 2, JSON.stringify(['合同附件', '曲线附件', '校验报告']));
  insertDecl.run(decl7Id, 'DJ-2026-007', '3月归档申报', '结算调整', 'archived', 'normal', fmt(addDays(now, -10)), cm1Id, ts1Id, 1, JSON.stringify(['结算附件']));
  insertDecl.run(decl8Id, 'DJ-2026-008', '5月退回补正申报', '售电', 'returned', 'overdue', fmt(addDays(now, -2)), cm1Id, null, 1, JSON.stringify(['合同附件', '曲线附件']));

  const insertAttachment = db.prepare(
    `INSERT INTO attachments (id, declaration_id, file_name, file_type, file_size, category, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertAttachment.run(uuidv4(), decl3Id, '结算表-5月.pdf', 'application/pdf', 1024000, '结算附件', ts1Id, fmt(addDays(now, -1)));

  insertAttachment.run(uuidv4(), decl4Id, '曲线数据.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 512000, '曲线附件', ts1Id, fmt(addDays(now, -2)));

  insertAttachment.run(uuidv4(), decl6Id, '购电合同.pdf', 'application/pdf', 2048000, '合同附件', ts1Id, fmt(addDays(now, -5)));
  insertAttachment.run(uuidv4(), decl6Id, '6月曲线.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 768000, '曲线附件', ts1Id, fmt(addDays(now, -4)));
  insertAttachment.run(uuidv4(), decl6Id, '校验报告.pdf', 'application/pdf', 1536000, '校验报告', ts1Id, fmt(addDays(now, -3)));

  insertAttachment.run(uuidv4(), decl7Id, '结算确认书.pdf', 'application/pdf', 896000, '结算附件', ts1Id, fmt(addDays(now, -14)));

  insertAttachment.run(uuidv4(), decl8Id, '售电合同.pdf', 'application/pdf', 1792000, '合同附件', ts1Id, fmt(addDays(now, -6)));
  insertAttachment.run(uuidv4(), decl8Id, '曲线数据.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 640000, '曲线附件', ts1Id, fmt(addDays(now, -5)));

  const insertException = db.prepare(
    `INSERT INTO exception_reasons (id, declaration_id, reason, category, recorded_by, recorded_at) VALUES (?, ?, ?, ?, ?, ?)`
  );

  insertException.run(uuidv4(), decl5Id, '已逾期3天，交易专员仍未处理', 'timeout', rm1Id, fmt(addDays(now, -2)));
  insertException.run(uuidv4(), decl5Id, '缺少合同附件和曲线附件，无法提交审核', 'missing_attachment', ts1Id, fmt(addDays(now, -1)));

  insertException.run(uuidv4(), decl8Id, '曲线校验不通过', 'curve_check_failed', rm1Id, fmt(addDays(now, -1)));

  const insertProcess = db.prepare(
    `INSERT INTO process_records (id, declaration_id, from_status, to_status, operator_id, action, remark, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertProcess.run(uuidv4(), decl3Id, 'pending', 'transferred', ts1Id, '认领申报单', '分配给交易专员李四处理', fmt(addDays(now, -2)));

  insertProcess.run(uuidv4(), decl4Id, 'pending', 'transferred', ts1Id, '认领申报单', '', fmt(addDays(now, -3)));
  insertProcess.run(uuidv4(), decl4Id, 'transferred', 'processing', ts1Id, '开始处理', '开始曲线核验，等待补充校验报告', fmt(addDays(now, -2)));

  insertProcess.run(uuidv4(), decl5Id, 'pending', 'transferred', ts1Id, '认领申报单', '', fmt(addDays(now, -5)));
  insertProcess.run(uuidv4(), decl5Id, 'transferred', 'processing', ts1Id, '开始处理', '', fmt(addDays(now, -4)));
  insertProcess.run(uuidv4(), decl5Id, 'processing', 'processing', rm1Id, '逾期标记', '已逾期3天，系统自动标记为逾期状态', fmt(addDays(now, -2)));

  insertProcess.run(uuidv4(), decl6Id, 'pending', 'transferred', ts1Id, '认领申报单', '', fmt(addDays(now, -6)));
  insertProcess.run(uuidv4(), decl6Id, 'transferred', 'processing', ts1Id, '开始处理', '', fmt(addDays(now, -5)));
  insertProcess.run(uuidv4(), decl6Id, 'processing', 'reviewed', ts1Id, '提交审核', '曲线校验通过，材料齐全，提交复核', fmt(addDays(now, -3)));

  insertProcess.run(uuidv4(), decl7Id, 'pending', 'transferred', ts1Id, '认领申报单', '', fmt(addDays(now, -15)));
  insertProcess.run(uuidv4(), decl7Id, 'transferred', 'processing', ts1Id, '开始处理', '', fmt(addDays(now, -14)));
  insertProcess.run(uuidv4(), decl7Id, 'processing', 'reviewed', ts1Id, '提交审核', '', fmt(addDays(now, -13)));
  insertProcess.run(uuidv4(), decl7Id, 'reviewed', 'archived', rm1Id, '归档', '审核通过，已归档', fmt(addDays(now, -12)));

  insertProcess.run(uuidv4(), decl8Id, 'processing', 'returned', rm1Id, '退回补正', '曲线校验不通过', fmt(addDays(now, -1)));

  const insertAuditNote = db.prepare(
    `INSERT INTO audit_notes (id, declaration_id, content, author_id, created_at) VALUES (?, ?, ?, ?, ?)`
  );

  insertAuditNote.run(uuidv4(), decl3Id, '请尽快处理此结算调整申报单，客户催办中', rm1Id, fmt(addDays(now, -1)));
  insertAuditNote.run(uuidv4(), decl5Id, '此申报单已逾期，请重点关注并跟进', rm1Id, fmt(addDays(now, -1)));
  insertAuditNote.run(uuidv4(), decl6Id, '材料齐全，曲线校验通过，建议通过复核', ts1Id, fmt(addDays(now, -3)));
  insertAuditNote.run(uuidv4(), decl8Id, '请补充曲线校验报告后重新提交', rm1Id, fmt(addDays(now, -1)));
}

let dbInstance: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (!dbInstance) {
    dbInstance = getDb();
    createTables(dbInstance);
    seedData(dbInstance);
  }
  return dbInstance;
}

@Global()
@Module({
  providers: [
    {
      provide: 'DATABASE',
      useFactory: () => getDatabase(),
    },
  ],
  exports: ['DATABASE'],
})
export class DatabaseModule {}
