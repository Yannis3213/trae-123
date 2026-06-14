import Database from 'better-sqlite3'
import { mkdirSync } from 'fs'
import { dirname } from 'path'

const DB_PATH = process.env.DB_PATH || './data/central_kitchen.db'

let db: Database.Database

export function getDb(): Database.Database {
  if (!db) {
    mkdirSync(dirname(DB_PATH), { recursive: true })
    db = new Database(DB_PATH)
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')
    initSchema(db)
    migrateSchema(db)
  }
  return db
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('production_clerk', 'qc_supervisor', 'production_manager')),
      display_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sample_records (
      id TEXT PRIMARY KEY,
      batch_no TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual',
      status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'pending_review', 'archived')),
      version INTEGER NOT NULL DEFAULT 1,
      current_step TEXT NOT NULL DEFAULT 'food_sample' CHECK(current_step IN ('food_sample', 'temperature', 'anomaly')),
      processing_stage TEXT NOT NULL DEFAULT 'clerk' CHECK(processing_stage IN ('clerk', 'qc_review', 'manager_approval', 'completed')),
      assigned_to TEXT,
      assigned_role TEXT CHECK(assigned_role IN ('production_clerk', 'qc_supervisor', 'production_manager')),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      sla_deadline TEXT,
      is_overdue INTEGER NOT NULL DEFAULT 0,
      returned_count INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS food_samples (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL UNIQUE,
      sample_name TEXT NOT NULL DEFAULT '',
      sample_amount TEXT NOT NULL DEFAULT '',
      sample_time TEXT NOT NULL DEFAULT '',
      sample_method TEXT NOT NULL DEFAULT '',
      keeper TEXT NOT NULL DEFAULT '',
      storage_location TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS temperature_records (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL UNIQUE,
      temp_value REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT '°C',
      recorded_at TEXT NOT NULL DEFAULT '',
      recorder TEXT NOT NULL DEFAULT '',
      equipment TEXT NOT NULL DEFAULT '',
      is_normal INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS anomaly_disposals (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL UNIQUE,
      has_anomaly INTEGER NOT NULL DEFAULT 0,
      anomaly_type TEXT NOT NULL DEFAULT '',
      anomaly_desc TEXT NOT NULL DEFAULT '',
      disposal_method TEXT NOT NULL DEFAULT '',
      disposal_result TEXT NOT NULL DEFAULT '',
      handler TEXT NOT NULL DEFAULT '',
      handled_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS anomaly_reasons (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL,
      reason_code TEXT NOT NULL,
      reason_text TEXT NOT NULL DEFAULT '',
      severity TEXT NOT NULL DEFAULT 'medium' CHECK(severity IN ('low', 'medium', 'high', 'critical')),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      file_url TEXT NOT NULL DEFAULT '',
      stored_path TEXT NOT NULL DEFAULT '',
      evidence_type TEXT NOT NULL DEFAULT 'other' CHECK(evidence_type IN ('food_sample', 'temperature', 'anomaly', 'signature', 'audit', 'other')),
      uploaded_by TEXT NOT NULL,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE,
      FOREIGN KEY (uploaded_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS process_logs (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      from_stage TEXT,
      to_stage TEXT,
      operator_id TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      remark TEXT NOT NULL DEFAULT '',
      version INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE,
      FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL,
      note TEXT NOT NULL,
      author_id TEXT NOT NULL,
      author_role TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE,
      FOREIGN KEY (author_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS batch_audit_records (
      id TEXT PRIMARY KEY,
      operation_type TEXT NOT NULL CHECK(operation_type IN ('submit', 'return', 'archive', 'qc_approve', 'forward_manager')),
      total_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      operator_id TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      remark TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS batch_audit_details (
      id TEXT PRIMARY KEY,
      audit_id TEXT NOT NULL,
      record_id TEXT NOT NULL,
      action_result TEXT NOT NULL CHECK(action_result IN ('success', 'failed')),
      error_message TEXT,
      FOREIGN KEY (audit_id) REFERENCES batch_audit_records(id) ON DELETE CASCADE,
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS batch_imports (
      id TEXT PRIMARY KEY,
      batch_no TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'offline_ledger',
      total_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      imported_by TEXT NOT NULL,
      imported_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (imported_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS batch_import_details (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      row_index INTEGER NOT NULL,
      raw_data TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('success', 'failed', 'pending')),
      error_message TEXT,
      record_id TEXT,
      FOREIGN KEY (batch_id) REFERENCES batch_imports(id) ON DELETE CASCADE,
      FOREIGN KEY (record_id) REFERENCES sample_records(id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_records_status ON sample_records(status);
    CREATE INDEX IF NOT EXISTS idx_records_stage ON sample_records(processing_stage);
    CREATE INDEX IF NOT EXISTS idx_records_batch ON sample_records(batch_no);
    CREATE INDEX IF NOT EXISTS idx_records_created_by ON sample_records(created_by);
    CREATE INDEX IF NOT EXISTS idx_records_assigned ON sample_records(assigned_to);
    CREATE INDEX IF NOT EXISTS idx_records_overdue ON sample_records(is_overdue) WHERE is_overdue = 1;
    CREATE INDEX IF NOT EXISTS idx_process_logs_record ON process_logs(record_id);
    CREATE INDEX IF NOT EXISTS idx_audit_notes_record ON audit_notes(record_id);
    CREATE INDEX IF NOT EXISTS idx_anomaly_reasons_record ON anomaly_reasons(record_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_record ON attachments(record_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  `)
}

function migrateSchema(db: Database.Database) {
  const cols = db.pragma('table_info(sample_records)') as { name: string }[]
  const colNames = new Set(cols.map(c => c.name))

  if (!colNames.has('processing_stage')) {
    db.exec(`ALTER TABLE sample_records ADD COLUMN processing_stage TEXT NOT NULL DEFAULT 'clerk'`)
  }
  if (!colNames.has('sla_deadline')) {
    db.exec(`ALTER TABLE sample_records ADD COLUMN sla_deadline TEXT`)
  }
  if (!colNames.has('is_overdue')) {
    db.exec(`ALTER TABLE sample_records ADD COLUMN is_overdue INTEGER NOT NULL DEFAULT 0`)
  }
  if (!colNames.has('returned_count')) {
    db.exec(`ALTER TABLE sample_records ADD COLUMN returned_count INTEGER NOT NULL DEFAULT 0`)
  }

  const logCols = db.pragma('table_info(process_logs)') as { name: string }[]
  const logColNames = new Set(logCols.map(c => c.name))
  if (!logColNames.has('from_stage')) {
    db.exec(`ALTER TABLE process_logs ADD COLUMN from_stage TEXT`)
  }
  if (!logColNames.has('to_stage')) {
    db.exec(`ALTER TABLE process_logs ADD COLUMN to_stage TEXT`)
  }
  if (!logColNames.has('version')) {
    db.exec(`ALTER TABLE process_logs ADD COLUMN version INTEGER`)
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS anomaly_reasons (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL,
      reason_code TEXT NOT NULL,
      reason_text TEXT NOT NULL DEFAULT '',
      severity TEXT NOT NULL DEFAULT 'medium' CHECK(severity IN ('low', 'medium', 'high', 'critical')),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_anomaly_reasons_record ON anomaly_reasons(record_id);

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      file_url TEXT NOT NULL DEFAULT '',
      stored_path TEXT NOT NULL DEFAULT '',
      evidence_type TEXT NOT NULL DEFAULT 'other' CHECK(evidence_type IN ('food_sample', 'temperature', 'anomaly', 'signature', 'audit', 'other')),
      uploaded_by TEXT NOT NULL,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE,
      FOREIGN KEY (uploaded_by) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_attachments_record ON attachments(record_id);

    CREATE TABLE IF NOT EXISTS batch_audit_records (
      id TEXT PRIMARY KEY,
      operation_type TEXT NOT NULL CHECK(operation_type IN ('submit', 'return', 'archive', 'qc_approve', 'forward_manager')),
      total_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      operator_id TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      remark TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS batch_audit_details (
      id TEXT PRIMARY KEY,
      audit_id TEXT NOT NULL,
      record_id TEXT NOT NULL,
      action_result TEXT NOT NULL CHECK(action_result IN ('success', 'failed')),
      error_message TEXT,
      FOREIGN KEY (audit_id) REFERENCES batch_audit_records(id) ON DELETE CASCADE,
      FOREIGN KEY (record_id) REFERENCES sample_records(id) ON DELETE CASCADE
    );
  `)

  // 升级 batch_audit_records CHECK 约束：旧库可能只有 submit/return/archive/forward 四种
  // SQLite 不支持 ALTER TABLE 修改 CHECK，需要重建表并迁移数据
  const barRows = db.pragma("table_info(batch_audit_records)") as any[]
  if (barRows.length > 0) {
    const masterRow = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='batch_audit_records'").get() as any
    const oldSql = masterRow?.sql || ''
    const NEEDLE = "'qc_approve'"
    if (!oldSql.includes(NEEDLE)) {
      const fkEnabled = db.pragma('foreign_keys') as any[]
      const fkOn = fkEnabled?.[0]?.foreign_keys === 1

      // try/finally 保证无论异常与否都恢复 foreign_keys 状态
      try {
        if (fkOn) db.exec('PRAGMA foreign_keys = OFF')

        const txn = db.transaction(() => {
          db.exec(`
            CREATE TABLE batch_audit_records_new (
              id TEXT PRIMARY KEY,
              operation_type TEXT NOT NULL CHECK(operation_type IN ('submit', 'return', 'archive', 'qc_approve', 'forward_manager')),
              total_count INTEGER NOT NULL DEFAULT 0,
              success_count INTEGER NOT NULL DEFAULT 0,
              fail_count INTEGER NOT NULL DEFAULT 0,
              operator_id TEXT NOT NULL,
              operator_role TEXT NOT NULL,
              remark TEXT NOT NULL DEFAULT '',
              created_at TEXT NOT NULL DEFAULT (datetime('now')),
              FOREIGN KEY (operator_id) REFERENCES users(id)
            );
          `)

          // 旧 operation_type 映射到新枚举：forward → forward_manager，未知值 → submit
          const oldRecords = db.prepare('SELECT * FROM batch_audit_records').all() as any[]
          const insertNew = db.prepare(`
            INSERT INTO batch_audit_records_new
              (id, operation_type, total_count, success_count, fail_count, operator_id, operator_role, remark, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          const OP_MAP: Record<string, string> = {
            submit: 'submit',
            return: 'return',
            archive: 'archive',
            forward: 'forward_manager',
            qc_approve: 'qc_approve',
            forward_manager: 'forward_manager',
          }
          for (const r of oldRecords) {
            const newType = OP_MAP[r.operation_type] || 'submit'
            const oldRemark = r.remark || ''
            const migratedRemark = newType !== r.operation_type
              ? (oldRemark ? `${oldRemark} [migrated: ${r.operation_type} → ${newType}]` : `[migrated: ${r.operation_type} → ${newType}]`)
              : oldRemark
            insertNew.run(r.id, newType, r.total_count, r.success_count, r.fail_count,
              r.operator_id, r.operator_role, migratedRemark, r.created_at)
          }

          db.exec('DROP TABLE batch_audit_records')
          db.exec('ALTER TABLE batch_audit_records_new RENAME TO batch_audit_records')
        })

        txn()
      } finally {
        // 无论成功或异常，确保 foreign_keys 恢复到原状态
        if (fkOn) db.exec('PRAGMA foreign_keys = ON')
      }
    }
  }
}

export function closeDb() {
  if (db) {
    db.close()
    db = undefined as any
  }
}
