import { db } from '../db/index.js';
import type { Order, OperationLog } from '../types.js';

export function logOperation(params: {
  orderId: number;
  userId: number;
  userName: string;
  userRole: string;
  action: string;
  description: string;
  fromStatus?: string;
  toStatus?: string;
}) {
  const stmt = db.prepare(`
    INSERT INTO operation_logs 
    (order_id, user_id, user_name, user_role, action, description, from_status, to_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    params.orderId,
    params.userId,
    params.userName,
    params.userRole,
    params.action,
    params.description,
    params.fromStatus || null,
    params.toStatus || null
  );
}

export function getOrderLogs(orderId: number): OperationLog[] {
  const stmt = db.prepare(`
    SELECT * FROM operation_logs 
    WHERE order_id = ? 
    ORDER BY created_at DESC
  `);
  return stmt.all(orderId) as OperationLog[];
}

export function updateOrderTimestamp(orderId: number) {
  const stmt = db.prepare(`
    UPDATE orders SET updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `);
  stmt.run(orderId);
}

export function generateOrderNo(): string {
  const now = new Date();
  const dateStr = now.getFullYear().toString() +
    (now.getMonth() + 1).toString().padStart(2, '0') +
    now.getDate().toString().padStart(2, '0');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `HJ${dateStr}${random}`;
}
