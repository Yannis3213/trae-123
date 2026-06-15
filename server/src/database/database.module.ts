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
  `);

  // exception_reasons 需要支持 category 迁移 (review_return / processing_return)
  // SQLite 不支持 ALTER TABLE 修改 CHECK，采用幂等重建方式
  const TARGET_CATS = "('missing_attachment','curve_check_failed','timeout','status_conflict','review_return','processing_return','other')";
  const tblInfo = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='exception_reasons'").get() as any;
  let needRebuild = true;
  if (tblInfo && tblInfo.sql && tblInfo.sql.includes(`review_return`)) {
    needRebuild = false;
  }

  if (needRebuild && tblInfo && tblInfo.sql) {
    // 已存在旧表：迁移数据
    db.exec(`
      ALTER TABLE exception_reasons RENAME TO exception_reasons_old;
      CREATE TABLE exception_reasons (
        id TEXT PRIMARY KEY,
        declaration_id TEXT NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
        reason TEXT NOT NULL,
        category TEXT NOT NULL CHECK(category IN ${TARGET_CATS}),
        recorded_by TEXT NOT NULL REFERENCES users(id),
        recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO exception_reasons (id, declaration_id, reason, category, recorded_by, recorded_at)
        SELECT id, declaration_id, reason, category, recorded_by, recorded_at FROM exception_reasons_old;
      DROP TABLE exception_reasons_old;
    `);
    console.log('[DB Migrated] exception_reasons category CHECK 已更新，保留旧数据');
  } else if (needRebuild) {
    // 新表不存在，直接创建
    db.exec(`
      CREATE TABLE exception_reasons (
        id TEXT PRIMARY KEY,
        declaration_id TEXT NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
        reason TEXT NOT NULL,
        category TEXT NOT NULL CHECK(category IN ${TARGET_CATS}),
        recorded_by TEXT NOT NULL REFERENCES users(id),
        recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
  }
}

function seedData(db: Database.Database) {
  const now = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');

  function addDays(d: Date, days: number): Date {
    const r = new Date(d);
    r.setDate(r.getDate() + days);
    return r;
  }

  // === 1. 用户：按 username 幂等 ===
  const findUser = db.prepare('SELECT id FROM users WHERE username = ?');
  const insertUser = db.prepare(
    'INSERT INTO users (id, username, password, display_name, role) VALUES (?, ?, ?, ?, ?)'
  );
  function upsertUser(username: string, password: string, display_name: string, role: string): string {
    const exist = findUser.get(username) as any;
    if (exist) return exist.id;
    const id = uuidv4();
    insertUser.run(id, username, password, display_name, role);
    return id;
  }
  const cm1Id = upsertUser('customer_manager1', 'password123', '客户经理-张三', 'customer_manager');
  const ts1Id = upsertUser('transaction_specialist1', 'password123', '交易专员-李四', 'transaction_specialist');
  const rm1Id = upsertUser('risk_manager1', 'password123', '风控经理-王五', 'risk_manager');

  // === 2. 申报单：按 serial_no 幂等 ===
  const findDecl = db.prepare('SELECT id FROM declarations WHERE serial_no = ?');
  const insertDecl = db.prepare(
    `INSERT INTO declarations (id, serial_no, title, type, status, overdue_level, deadline, creator_id, assignee_id, version, required_attachments)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  function upsertDecl(
    serial_no: string, title: string, type: string, status: string, overdue_level: string,
    daysOffset: number, creator: string, assignee: string | null, version: number, req: string[]
  ): string {
    const exist = findDecl.get(serial_no) as any;
    if (exist) return exist.id;
    const id = uuidv4();
    insertDecl.run(id, serial_no, title, type, status, overdue_level, fmt(addDays(now, daysOffset)), creator, assignee, version, JSON.stringify(req));
    return id;
  }
  const decl1Id = upsertDecl('DJ-2026-001', '6月购电交易申报', '购电', 'pending', 'normal', 7, cm1Id, null, 1, ['合同附件', '曲线附件']);
  const decl2Id = upsertDecl('DJ-2026-002', '6月售电交易申报', '售电', 'pending', 'approaching', 2, cm1Id, null, 1, ['合同附件', '报价附件']);
  const decl3Id = upsertDecl('DJ-2026-003', '5月结算调整申报', '结算调整', 'transferred', 'normal', 5, cm1Id, ts1Id, 1, ['结算附件']);
  const decl4Id = upsertDecl('DJ-2026-004', '6月曲线校验申报', '曲线校验', 'processing', 'normal', 4, cm1Id, ts1Id, 1, ['曲线附件', '校验报告']);
  const decl5Id = upsertDecl('DJ-2026-005', '4月逾期售电申报', '售电', 'processing', 'overdue', -3, cm1Id, ts1Id, 1, ['合同附件', '曲线附件']);
  const decl6Id = upsertDecl('DJ-2026-006', '5月复核申报', '购电', 'reviewed', 'approaching', 1, cm1Id, ts1Id, 2, ['合同附件', '曲线附件', '校验报告']);
  const decl7Id = upsertDecl('DJ-2026-007', '3月归档申报', '结算调整', 'archived', 'normal', -10, cm1Id, ts1Id, 1, ['结算附件']);
  const decl8Id = upsertDecl('DJ-2026-008', '5月退回补正申报', '售电', 'returned', 'overdue', -2, cm1Id, null, 1, ['合同附件', '曲线附件']);

  // === 3. 附件：按 declaration_id + category + file_name 幂等 ===
  const findAttach = db.prepare('SELECT id FROM attachments WHERE declaration_id = ? AND category = ? AND file_name = ?');
  const insertAttachment = db.prepare(
    `INSERT INTO attachments (id, declaration_id, file_name, file_type, file_size, category, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  function upsertAttach(declId: string, fileName: string, fileType: string, size: number, cat: string, uploader: string, daysOffset: number) {
    const exist = findAttach.get(declId, cat, fileName) as any;
    if (exist) return;
    insertAttachment.run(uuidv4(), declId, fileName, fileType, size, cat, uploader, fmt(addDays(now, daysOffset)));
  }
  upsertAttach(decl3Id, '结算表-5月.pdf', 'application/pdf', 1024000, '结算附件', ts1Id, -1);
  upsertAttach(decl4Id, '曲线数据.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 512000, '曲线附件', ts1Id, -2);
  upsertAttach(decl6Id, '购电合同.pdf', 'application/pdf', 2048000, '合同附件', ts1Id, -5);
  upsertAttach(decl6Id, '6月曲线.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 768000, '曲线附件', ts1Id, -4);
  upsertAttach(decl6Id, '校验报告.pdf', 'application/pdf', 1536000, '校验报告', ts1Id, -3);
  upsertAttach(decl7Id, '结算确认书.pdf', 'application/pdf', 896000, '结算附件', ts1Id, -14);
  upsertAttach(decl8Id, '售电合同.pdf', 'application/pdf', 1792000, '合同附件', ts1Id, -6);
  upsertAttach(decl8Id, '曲线数据.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 640000, '曲线附件', ts1Id, -5);

  // === 4. 异常原因：按 declaration_id + category + reason 前30字幂等 ===
  const findException = db.prepare('SELECT id FROM exception_reasons WHERE declaration_id = ? AND category = ?');
  const insertException = db.prepare(
    `INSERT INTO exception_reasons (id, declaration_id, reason, category, recorded_by, recorded_at) VALUES (?, ?, ?, ?, ?, ?)`
  );
  function upsertException(declId: string, reason: string, cat: string, recorder: string, daysOffset: number) {
    const exist = findException.get(declId, cat) as any;
    if (exist) return;
    insertException.run(uuidv4(), declId, reason, cat, recorder, fmt(addDays(now, daysOffset)));
  }
  upsertException(decl5Id, '已逾期3天，交易专员仍未处理', 'timeout', rm1Id, -2);
  upsertException(decl5Id, '缺少合同附件和曲线附件，无法提交审核', 'missing_attachment', ts1Id, -1);
  upsertException(decl8Id, '曲线校验不通过', 'curve_check_failed', rm1Id, -1);

  // === 5. 处理记录：按 declaration_id + from_status + to_status + action 幂等（取第一条） ===
  const findProcess = db.prepare('SELECT id FROM process_records WHERE declaration_id = ? AND from_status = ? AND to_status = ? AND action = ?');
  const insertProcess = db.prepare(
    `INSERT INTO process_records (id, declaration_id, from_status, to_status, operator_id, action, remark, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  function upsertProcess(declId: string, from: string, to: string, op: string, action: string, remark: string, daysOffset: number) {
    const exist = findProcess.get(declId, from, to, action) as any;
    if (exist) return;
    insertProcess.run(uuidv4(), declId, from, to, op, action, remark, fmt(addDays(now, daysOffset)));
  }
  upsertProcess(decl3Id, 'pending', 'transferred', ts1Id, '认领申报单', '分配给交易专员李四处理', -2);
  upsertProcess(decl4Id, 'pending', 'transferred', ts1Id, '认领申报单', '', -3);
  upsertProcess(decl4Id, 'transferred', 'processing', ts1Id, '开始处理', '开始曲线核验，等待补充校验报告', -2);
  upsertProcess(decl5Id, 'pending', 'transferred', ts1Id, '认领申报单', '', -5);
  upsertProcess(decl5Id, 'transferred', 'processing', ts1Id, '开始处理', '', -4);
  upsertProcess(decl5Id, 'processing', 'processing', rm1Id, '逾期标记', '已逾期3天，系统自动标记为逾期状态', -2);
  upsertProcess(decl6Id, 'pending', 'transferred', ts1Id, '认领申报单', '', -6);
  upsertProcess(decl6Id, 'transferred', 'processing', ts1Id, '开始处理', '', -5);
  upsertProcess(decl6Id, 'processing', 'reviewed', ts1Id, '提交审核', '曲线校验通过，材料齐全，提交复核', -3);
  upsertProcess(decl7Id, 'pending', 'transferred', ts1Id, '认领申报单', '', -15);
  upsertProcess(decl7Id, 'transferred', 'processing', ts1Id, '开始处理', '', -14);
  upsertProcess(decl7Id, 'processing', 'reviewed', ts1Id, '提交审核', '', -13);
  upsertProcess(decl7Id, 'reviewed', 'archived', rm1Id, '归档', '审核通过，已归档', -12);
  upsertProcess(decl8Id, 'processing', 'returned', rm1Id, '退回补正', '曲线校验不通过', -1);

  // === 6. 审核备注：按 declaration_id + content 前30字幂等 ===
  const findAuditNote = db.prepare('SELECT id FROM audit_notes WHERE declaration_id = ? AND substr(content, 1, 30) = substr(?, 1, 30)');
  const insertAuditNote = db.prepare(
    `INSERT INTO audit_notes (id, declaration_id, content, author_id, created_at) VALUES (?, ?, ?, ?, ?)`
  );
  function upsertAuditNote(declId: string, content: string, author: string, daysOffset: number) {
    const exist = findAuditNote.get(declId, content) as any;
    if (exist) return;
    insertAuditNote.run(uuidv4(), declId, content, author, fmt(addDays(now, daysOffset)));
  }
  upsertAuditNote(decl3Id, '请尽快处理此结算调整申报单，客户催办中', rm1Id, -1);
  upsertAuditNote(decl5Id, '此申报单已逾期，请重点关注并跟进', rm1Id, -1);
  upsertAuditNote(decl6Id, '材料齐全，曲线校验通过，建议通过复核', ts1Id, -3);
  upsertAuditNote(decl8Id, '请补充曲线校验报告后重新提交', rm1Id, -1);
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
