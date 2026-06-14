import { Injectable, OnModuleInit } from '@nestjs/common';
import Database from 'better-sqlite3';
import { mkdirSync } from 'fs';
import { dirname } from 'path';

const DB_PATH = process.env.DB_PATH || 'data/app.db';

@Injectable()
export class DatabaseService implements OnModuleInit {
  private db!: Database.Database;

  onModuleInit() {
    mkdirSync(dirname(DB_PATH), { recursive: true });
    this.db = new Database(DB_PATH);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.initializeSchema();
  }

  private initializeSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS "check" (
        id TEXT PRIMARY KEY,
        abnormal_trade_id TEXT NOT NULL,
        abnormal_type TEXT NOT NULL,
        customer_name TEXT NOT NULL,
        customer_code TEXT NOT NULL,
        trade_detail TEXT NOT NULL,
        trade_time TEXT NOT NULL,
        abnormal_amount REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending_correction' CHECK(status IN ('pending_correction', 'under_review', 'completed')),
        current_handler_id TEXT NOT NULL,
        current_handler_role TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        deadline TEXT NOT NULL,
        check_conclusion TEXT,
        supplementary_materials TEXT,
        submitted_at TEXT,
        submitted_by TEXT,
        review_opinion TEXT,
        review_passed INTEGER,
        reviewed_at TEXT,
        reviewed_by TEXT,
        confirm_opinion TEXT,
        confirm_passed INTEGER,
        confirmed_at TEXT,
        confirmed_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('advisor', 'compliance', 'manager'))
      );

      CREATE TABLE IF NOT EXISTS attachment (
        id TEXT PRIMARY KEY,
        check_id TEXT NOT NULL,
        file_name TEXT NOT NULL,
        file_type TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        file_path TEXT NOT NULL,
        category TEXT NOT NULL CHECK(category IN ('abnormal_material', 'registration_evidence', 'review_evidence', 'confirm_evidence')),
        uploaded_by TEXT NOT NULL,
        uploaded_at TEXT NOT NULL,
        FOREIGN KEY (check_id) REFERENCES "check"(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS processing_record (
        id TEXT PRIMARY KEY,
        check_id TEXT NOT NULL,
        action TEXT NOT NULL CHECK(action IN ('create', 'submit', 'review_pass', 'review_reject', 'confirm_pass', 'confirm_reject', 'return', 'abnormal_stop')),
        operator_id TEXT NOT NULL,
        operator_role TEXT NOT NULL,
        remark TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (check_id) REFERENCES "check"(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS abnormal_reason (
        id TEXT PRIMARY KEY,
        check_id TEXT NOT NULL,
        reason TEXT NOT NULL,
        category TEXT NOT NULL CHECK(category IN ('missing_material', 'timeout', 'missing_evidence', 'status_conflict', 'version_conflict', 'wrong_role', 'wrong_handler')),
        created_at TEXT NOT NULL,
        FOREIGN KEY (check_id) REFERENCES "check"(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS ledger_batch (
        id TEXT PRIMARY KEY,
        batch_no TEXT NOT NULL UNIQUE,
        source TEXT NOT NULL,
        imported_at TEXT NOT NULL,
        record_count INTEGER NOT NULL,
        conflict_count INTEGER NOT NULL DEFAULT 0,
        difference_count INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS ledger_mapping (
        id TEXT PRIMARY KEY,
        check_id TEXT NOT NULL,
        batch_id TEXT NOT NULL,
        offline_data TEXT NOT NULL,
        difference_note TEXT,
        FOREIGN KEY (check_id) REFERENCES "check"(id) ON DELETE CASCADE,
        FOREIGN KEY (batch_id) REFERENCES ledger_batch(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_check_status ON "check"(status);
      CREATE INDEX IF NOT EXISTS idx_check_handler ON "check"(current_handler_id);
      CREATE INDEX IF NOT EXISTS idx_check_abnormal_trade ON "check"(abnormal_trade_id);
      CREATE INDEX IF NOT EXISTS idx_attachment_check ON attachment(check_id);
      CREATE INDEX IF NOT EXISTS idx_record_check ON processing_record(check_id);
      CREATE INDEX IF NOT EXISTS idx_reason_check ON abnormal_reason(check_id);
      CREATE INDEX IF NOT EXISTS idx_mapping_batch ON ledger_mapping(batch_id);
    `);
  }

  getDb(): Database.Database {
    return this.db;
  }

  query<T = any>(sql: string, params?: any[]): T[] {
    const stmt = this.db.prepare(sql);
    return stmt.all(...(params || [])) as T[];
  }

  run(sql: string, params?: any[]): Database.RunResult {
    const stmt = this.db.prepare(sql);
    return stmt.run(...(params || []));
  }

  get<T = any>(sql: string, params?: any[]): T | undefined {
    const stmt = this.db.prepare(sql);
    return stmt.get(...(params || [])) as T | undefined;
  }
}
