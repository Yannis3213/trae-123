import { Hono } from 'hono';
import { getDb } from '../db/index.js';

const app = new Hono();

app.get('/', (c) => {
  const db = getDb();
  const user = c.get('user');
  const { requisition_id, action, operator_id, startDate, endDate, page = '1', pageSize = '20' } = c.req.query();
  const p = Number(page);
  const ps = Number(pageSize);
  const conditions = [];
  const params = [];

  let scope_note = null;
  if (user.role === '收样员') {
    conditions.push('r.applicant_id = ?');
    params.push(user.id);
    scope_note = '仅显示我申请的领用单的审计';
  } else if (user.role === '检测工程师') {
    conditions.push('r.current_handler_id = ?');
    params.push(user.id);
    scope_note = '仅显示分配给我的领用单的审计';
  } else if (user.role === '实验室主任') {
    scope_note = '显示全部领用单的审计';
  }

  if (requisition_id) { conditions.push('a.requisition_id = ?'); params.push(Number(requisition_id)); }
  if (action) { conditions.push('a.action = ?'); params.push(action); }
  if (operator_id) {
    if (Number(operator_id) !== user.id && user.role !== '实验室主任') {
      return c.json({ error: '权限不足：不能筛选其他操作人的审计记录' }, 403);
    }
    conditions.push('a.operator_id = ?');
    params.push(Number(operator_id));
  }
  if (startDate) { conditions.push("a.created_at >= ?"); params.push(startDate); }
  if (endDate) { conditions.push("a.created_at <= ?"); params.push(endDate); }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM audit_trails a LEFT JOIN requisitions r ON a.requisition_id = r.id ${where}`).get(...params).cnt;
  const list = db.prepare(
    `SELECT a.*, r.order_no FROM audit_trails a LEFT JOIN requisitions r ON a.requisition_id = r.id ${where} ORDER BY a.created_at DESC LIMIT ? OFFSET ?`
  ).all(...params, ps, (p - 1) * ps);

  return c.json({ list, total, page: p, pageSize: ps, scope: user.role, scope_note });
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
