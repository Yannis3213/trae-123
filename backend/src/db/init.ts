import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDb } from './connection.js';
import { CONFIG } from '../config/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const initDb = () => {
  const dataDir = path.resolve(__dirname, '../../../data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const uploadsDir = path.resolve(__dirname, '../../../uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS USER (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('STORE_MANAGER', 'QC_SPECIALIST', 'OPERATIONS_MANAGER')),
      name TEXT NOT NULL,
      store TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS DISH_ORDER (
      id TEXT PRIMARY KEY,
      order_no TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PENDING_SUBMIT', 'PENDING_VERIFY', 'VERIFIED', 'PENDING_REVIEW', 'ARCHIVED', 'REJECTED', 'EXCEPTION')),
      priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
      creator_id TEXT NOT NULL,
      creator_name TEXT NOT NULL,
      current_handler_id TEXT NOT NULL,
      current_handler_name TEXT NOT NULL,
      deadline DATETIME,
      version INTEGER NOT NULL DEFAULT 1,
      dish_name TEXT,
      dish_category TEXT,
      recipe TEXT,
      dish_image TEXT,
      cost_price DECIMAL(10,2),
      sale_price DECIMAL(10,2),
      gross_margin DECIMAL(5,2),
      promotion_strategy TEXT,
      store_scope TEXT,
      launch_date DATE,
      sale_period TEXT,
      import_batch_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ATTACHMENT (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      file_path TEXT NOT NULL,
      evidence_type TEXT NOT NULL CHECK (evidence_type IN ('MENU', 'PRICE', 'STORE', 'OTHER')),
      uploaded_by TEXT NOT NULL,
      uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS PROCESS_RECORD (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      operator_id TEXT NOT NULL,
      operator_name TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      remark TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS EXCEPTION_REASON (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('MISSING_EVIDENCE', 'STATUS_CONFLICT', 'VERSION_EXPIRED', 'PERMISSION_DENIED', 'TIME_OUT', 'DATA_CONFLICT', 'DUPLICATE_SUBMIT')),
      message TEXT NOT NULL,
      operator_id TEXT NOT NULL,
      resolved BOOLEAN DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS IMPORT_BATCH (
      id TEXT PRIMARY KEY,
      batch_no TEXT UNIQUE NOT NULL,
      source TEXT NOT NULL,
      total_count INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      fail_count INTEGER NOT NULL DEFAULT 0,
      imported_by TEXT NOT NULL,
      conflict_details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_order_status ON DISH_ORDER(status);
    CREATE INDEX IF NOT EXISTS idx_order_handler ON DISH_ORDER(current_handler_id);
    CREATE INDEX IF NOT EXISTS idx_order_creator ON DISH_ORDER(creator_id);
    CREATE INDEX IF NOT EXISTS idx_order_deadline ON DISH_ORDER(deadline);
    CREATE INDEX IF NOT EXISTS idx_record_order ON PROCESS_RECORD(order_id);
    CREATE INDEX IF NOT EXISTS idx_attachment_order ON ATTACHMENT(order_id);
    CREATE INDEX IF NOT EXISTS idx_exception_order ON EXCEPTION_REASON(order_id);
  `);

  console.log('Database initialized successfully.');
};

initDb();
