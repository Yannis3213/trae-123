import { db } from './index.js';

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      city TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_dispatch',
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_address TEXT NOT NULL,
      service_type TEXT NOT NULL,
      appointment_time TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      is_overdue INTEGER NOT NULL DEFAULT 0,
      exception_type TEXT NOT NULL DEFAULT 'none',
      exception_reason TEXT,
      review_opinion TEXT,
      correction_note TEXT,
      registrar_id INTEGER NOT NULL,
      audit_supervisor_id INTEGER,
      review_leader_id INTEGER,
      dispatch_customer_service_id INTEGER,
      service_supervisor_id INTEGER,
      city_manager_id INTEGER,
      city TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime')),
      closed_at TEXT,
      FOREIGN KEY (registrar_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS operation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      action TEXT NOT NULL,
      description TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      uploaded_by INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );

    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_category ON orders(category);
    CREATE INDEX IF NOT EXISTS idx_orders_city ON orders(city);
    CREATE INDEX IF NOT EXISTS idx_orders_is_overdue ON orders(is_overdue);
    CREATE INDEX IF NOT EXISTS idx_orders_exception_type ON orders(exception_type);
    CREATE INDEX IF NOT EXISTS idx_operation_logs_order_id ON operation_logs(order_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_order_id ON attachments(order_id);
  `);

  console.log('Database initialized successfully.');
}
