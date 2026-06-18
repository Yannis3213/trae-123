import { Hono } from 'hono';
import { getDb } from '../db/index.js';

const app = new Hono();

app.get('/', (c) => {
  const db = getDb();
  const { requisition_id, action, operator_id, startDate, endDate, page = '1', pageSize = '20' } = c.req.query();
  const p = Number(page);
  const ps = Number(pageSize);
  const conditions = [];
  const params = [];

  if (requisition_id) { conditions.push('a.requisition_id = ?'); params.push(Number(requisition_id)); }
  if (action) { conditions.push('a.action = ?'); params.push(action); }
  if (operator_id) { conditions.push('a.operator_id = ?'); params.push(Number(operator_id)); }
  if (startDate) { conditions.push("a.created_at >= ?"); params.push(startDate); }
  if (endDate) { conditions.push("a.created_at <= ?"); params.push(endDate); }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM audit_trails a ${where}`).get(...params).cnt;
  const list = db.prepare(
    `SELECT a.*, r.order_no FROM audit_trails a LEFT JOIN requisitions r ON a.requisition_id = r.id ${where} ORDER BY a.created_at DESC LIMIT ? OFFSET ?`
  ).all(...params, ps, (p - 1) * ps);

  return c.json({ list, total, page: p, pageSize: ps });
});

app.get('/requisition/:id', (c) => {
  const db = getDb();
  const id = Number(c.req.param('id'));
  const auditTrails = db.prepare(
    'SELECT a.*, r.order_no FROM audit_trails a LEFT JOIN requisitions r ON a.requisition_id = r.id WHERE a.requisition_id = ? ORDER BY a.created_at DESC'
  ).all(id);
  return c.json({ auditTrails });
});

export default app;
