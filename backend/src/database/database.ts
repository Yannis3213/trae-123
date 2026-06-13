import Database, { type Database as DatabaseType } from 'better-sqlite3';
import { mkdirSync } from 'fs';
import { join } from 'path';

const dataDir = join(process.cwd(), 'data');
mkdirSync(dataDir, { recursive: true });

const dbPath = join(dataDir, 'progress.db');
const db: DatabaseType = new Database(dbPath);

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

export { db };
