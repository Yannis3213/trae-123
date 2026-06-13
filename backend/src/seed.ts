import Database from 'better-sqlite3';
import { mkdirSync } from 'fs';
import { join } from 'path';
import { v4 as uuidv4 } from 'uuid';

const dataDir = join(process.cwd(), 'data');
mkdirSync(dataDir, { recursive: true });

const dbPath = join(dataDir, 'progress.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('registrar', 'reviewer', 'approver'))
  );

  CREATE TABLE IF NOT EXISTS import_batches (
    id TEXT PRIMARY KEY,
    batchNo TEXT NOT NULL UNIQUE,
    importSource TEXT NOT NULL,
    totalCount INTEGER NOT NULL DEFAULT 0,
    successCount INTEGER NOT NULL DEFAULT 0,
    failCount INTEGER NOT NULL DEFAULT 0,
    importedAt TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS progress_reports (
    id TEXT PRIMARY KEY,
    reportNo TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    module TEXT NOT NULL CHECK(module IN ('weekly', 'deviation', 'owner')),
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'pending_review', 'pending_approval', 'approved', 'returned')),
    currentHandlerId TEXT NOT NULL REFERENCES users(id),
    currentHandlerRole TEXT NOT NULL,
    creatorId TEXT NOT NULL REFERENCES users(id),
    version INTEGER NOT NULL DEFAULT 1,
    importBatchId TEXT REFERENCES import_batches(id),
    importSource TEXT,
    offlineLedgerNo TEXT,
    content TEXT NOT NULL DEFAULT '{}',
    createdAt TEXT NOT NULL DEFAULT (datetime('now')),
    updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    reportId TEXT NOT NULL REFERENCES progress_reports(id) ON DELETE CASCADE,
    fileName TEXT NOT NULL,
    fileType TEXT NOT NULL,
    fileSize INTEGER NOT NULL DEFAULT 0,
    content TEXT,
    uploadedAt TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS processing_records (
    id TEXT PRIMARY KEY,
    reportId TEXT NOT NULL REFERENCES progress_reports(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    fromStatus TEXT NOT NULL,
    toStatus TEXT NOT NULL,
    operatorId TEXT NOT NULL REFERENCES users(id),
    operatorRole TEXT NOT NULL,
    comment TEXT,
    processedAt TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    reportId TEXT REFERENCES progress_reports(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    operatorId TEXT NOT NULL REFERENCES users(id),
    operatorRole TEXT NOT NULL,
    beforeStatus TEXT,
    afterStatus TEXT,
    detail TEXT,
    failureReason TEXT,
    createdAt TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS import_results (
    id TEXT PRIMARY KEY,
    batchId TEXT NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
    rowNo INTEGER NOT NULL,
    reportNo TEXT NOT NULL,
    success INTEGER NOT NULL DEFAULT 0,
    reason TEXT,
    reportId TEXT REFERENCES progress_reports(id)
  );

  CREATE INDEX IF NOT EXISTS idx_reports_status ON progress_reports(status);
  CREATE INDEX IF NOT EXISTS idx_reports_module ON progress_reports(module);
  CREATE INDEX IF NOT EXISTS idx_reports_handler ON progress_reports(currentHandlerId);
  CREATE INDEX IF NOT EXISTS idx_reports_creator ON progress_reports(creatorId);
  CREATE INDEX IF NOT EXISTS idx_audit_report ON audit_logs(reportId);
  CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(createdAt);
  CREATE INDEX IF NOT EXISTS idx_processing_report ON processing_records(reportId);
  CREATE INDEX IF NOT EXISTS idx_import_batch ON import_results(batchId);
`);

db.exec(`
  INSERT OR IGNORE INTO users (id, name, role) VALUES ('u1', '张监理（进度登记员）', 'registrar');
  INSERT OR IGNORE INTO users (id, name, role) VALUES ('u2', '李主管（进度审核主管）', 'reviewer');
  INSERT OR IGNORE INTO users (id, name, role) VALUES ('u3', '王总监（复核负责人）', 'approver');
`);

function seed() {
  db.exec(`
    DELETE FROM import_results;
    DELETE FROM audit_logs;
    DELETE FROM processing_records;
    DELETE FROM attachments;
    DELETE FROM progress_reports;
    DELETE FROM import_batches;
  `);

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

  const report1Id = uuidv4();
  const report2Id = uuidv4();
  const report3Id = uuidv4();

  const insertReport = db.prepare(
    `INSERT INTO progress_reports (id, reportNo, title, module, status, currentHandlerId, currentHandlerRole, creatorId, version, importBatchId, importSource, offlineLedgerNo, content, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertReport.run(
    report1Id, 'RPT-W001', '周报-第一周进度汇报', 'weekly', 'pending_review', 'u2', 'reviewer', 'u1', 1, null, null, 'WL-2024-001',
    JSON.stringify({
      reportingPeriod: '2026年第24周（6月9日-6月15日）',
      progressSummary: '本周完成了主体结构2层浇筑，配套管线预埋同步推进。',
      completedItems: '1. 二层梁板模板及钢筋绑扎完成\n2. 混凝土浇筑完成\n3. 水电管线预埋完成',
      nextWeekPlan: '1. 三层结构施工\n2. 安全巡检\n3. 材料进场验收',
      issues: '混凝土供应偶有延迟，已协调备用供应商。'
    }),
    now, now
  );

  insertReport.run(
    report2Id, 'RPT-D001', '偏差报告-材料供应延迟', 'deviation', 'approved', 'u3', 'approver', 'u1', 3, null, null, 'WL-2024-002',
    JSON.stringify({
      plannedProgress: 35,
      actualProgress: 28,
      deviationRate: 7,
      deviationReason: '钢筋供应商产能不足，交货延迟3天；雨季影响混凝土浇筑。',
      correctiveAction: '1. 增加第二供应商\n2. 调整施工顺序，优先室内作业\n3. 雨季施工方案落实'
    }),
    now, now
  );

  insertReport.run(
    report3Id, 'RPT-O001', '业主通知-设计变更确认', 'owner', 'returned', 'u1', 'registrar', 'u1', 2, null, null, 'WL-2024-003',
    JSON.stringify({
      milestoneAchieved: ['地基验槽通过', '主体结构2层完成'],
      riskWarnings: ['材料供应延迟风险', '雨季施工质量风险'],
      overallAssessment: '整体进度可控，偏差在允许范围内，需关注材料供应。',
      ownerComments: '同意赶工方案，追加费用另行协商。'
    }),
    now, now
  );

  const insertProcessingRecord = db.prepare(
    `INSERT INTO processing_records (id, reportId, action, fromStatus, toStatus, operatorId, operatorRole, comment, processedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertProcessingRecord.run(uuidv4(), report1Id, 'submit', 'draft', 'pending_review', 'u1', 'registrar', '提交审核', now);

  insertProcessingRecord.run(uuidv4(), report2Id, 'submit', 'draft', 'pending_review', 'u1', 'registrar', '提交审核', now);
  insertProcessingRecord.run(uuidv4(), report2Id, 'review', 'pending_review', 'pending_approval', 'u2', 'reviewer', '审核通过', now);
  insertProcessingRecord.run(uuidv4(), report2Id, 'approve', 'pending_approval', 'approved', 'u3', 'approver', '批准通过', now);

  insertProcessingRecord.run(uuidv4(), report3Id, 'submit', 'draft', 'pending_review', 'u1', 'registrar', '提交审核', now);
  insertProcessingRecord.run(uuidv4(), report3Id, 'return', 'pending_review', 'returned', 'u2', 'reviewer', '信息不完整，请补充', now);

  const insertAuditLog = db.prepare(
    `INSERT INTO audit_logs (id, reportId, action, operatorId, operatorRole, beforeStatus, afterStatus, detail, failureReason, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertAuditLog.run(uuidv4(), report1Id, 'submit', 'u1', 'registrar', 'draft', 'pending_review', '提交周报审核', null, now);
  insertAuditLog.run(uuidv4(), report1Id, 'create', 'u1', 'registrar', null, 'draft', '创建周报', null, now);

  insertAuditLog.run(uuidv4(), report2Id, 'create', 'u1', 'registrar', null, 'draft', '创建偏差报告', null, now);
  insertAuditLog.run(uuidv4(), report2Id, 'submit', 'u1', 'registrar', 'draft', 'pending_review', '提交偏差报告审核', null, now);
  insertAuditLog.run(uuidv4(), report2Id, 'review', 'u2', 'reviewer', 'pending_review', 'pending_approval', '审核通过', null, now);
  insertAuditLog.run(uuidv4(), report2Id, 'approve', 'u3', 'approver', 'pending_approval', 'approved', '批准通过', null, now);

  insertAuditLog.run(uuidv4(), report3Id, 'create', 'u1', 'registrar', null, 'draft', '创建业主通知', null, now);
  insertAuditLog.run(uuidv4(), report3Id, 'submit', 'u1', 'registrar', 'draft', 'pending_review', '提交业主通知审核', null, now);
  insertAuditLog.run(uuidv4(), report3Id, 'return', 'u2', 'reviewer', 'pending_review', 'returned', '退回补充信息', null, now);

  const batchId = uuidv4();
  const batchNo = `IMP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}`;

  db.prepare(
    `INSERT INTO import_batches (id, batchNo, importSource, totalCount, successCount, failCount, importedAt) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(batchId, batchNo, '离线台账', 3, 2, 1, now);

  const importReport1Id = uuidv4();
  const importReport2Id = uuidv4();

  db.prepare(
    `INSERT INTO progress_reports (id, reportNo, title, module, status, currentHandlerId, currentHandlerRole, creatorId, version, importBatchId, importSource, offlineLedgerNo, content, createdAt, updatedAt) VALUES (?, ?, ?, ?, 'pending_review', ?, 'reviewer', 'u1', 1, ?, ?, ?, ?, datetime('now'), datetime('now'))`
  ).run(importReport1Id, 'RPT-B001', '批量导入-周报1', 'weekly', 'u2', batchId, '离线台账', 'WL-B001', JSON.stringify({ summary: '批量导入周报' }));
  db.prepare(
    `INSERT INTO progress_reports (id, reportNo, title, module, status, currentHandlerId, currentHandlerRole, creatorId, version, importBatchId, importSource, offlineLedgerNo, content, createdAt, updatedAt) VALUES (?, ?, ?, ?, 'pending_review', ?, 'reviewer', 'u1', 1, ?, ?, ?, ?, datetime('now'), datetime('now'))`
  ).run(importReport2Id, 'RPT-B002', '批量导入-偏差1', 'deviation', 'u2', batchId, '离线台账', 'WL-B002', JSON.stringify({ deviationType: '批量偏差' }));

  db.prepare(
    `INSERT INTO import_results (id, batchId, rowNo, reportNo, success, reason, reportId) VALUES (?, ?, ?, ?, 1, NULL, ?)`
  ).run(uuidv4(), batchId, 1, 'RPT-B001', importReport1Id);
  db.prepare(
    `INSERT INTO import_results (id, batchId, rowNo, reportNo, success, reason, reportId) VALUES (?, ?, ?, ?, 1, NULL, ?)`
  ).run(uuidv4(), batchId, 2, 'RPT-B002', importReport2Id);
  db.prepare(
    `INSERT INTO import_results (id, batchId, rowNo, reportNo, success, reason, reportId) VALUES (?, ?, ?, ?, 0, ?, NULL)`
  ).run(uuidv4(), batchId, 3, 'RPT-D001', '报告编号重复: RPT-D001');

  insertAuditLog.run(uuidv4(), importReport1Id, 'batch_import', 'u1', 'registrar', null, 'pending_review', '批量导入: RPT-B001', null, now);
  insertAuditLog.run(uuidv4(), importReport2Id, 'batch_import', 'u1', 'registrar', null, 'pending_review', '批量导入: RPT-B002', null, now);

  console.log('Seed data inserted successfully!');
  console.log('- 3 progress reports (weekly/pending_review, deviation/approved, owner/returned)');
  console.log('- Processing records for each transition');
  console.log('- Audit log entries for each action');
  console.log('- 1 import batch with 3 results (2 success, 1 fail)');

  db.close();
}

seed();
