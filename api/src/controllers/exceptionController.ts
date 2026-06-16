import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';
import type { AuthUser } from '../middleware/auth.js';
import {
  ACTION_TYPES,
  getActionDisabledReason,
} from '../utils/permissions.js';

const exceptions = new Hono();

exceptions.use('/*', authMiddleware);

exceptions.post('/:id/exceptions', async (c) => {
  const db = getDb();
  const formId = parseInt(c.req.param('id'), 10);
  const body = await c.req.json() as { reason: string; category: string };
  const user = c.get('user') as AuthUser;

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(formId) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  const permReason = getActionDisabledReason(user.role, form.status, form.alertLevel, ACTION_TYPES.ADD_EXCEPTION);
  if (permReason) {
    return c.json({ error: permReason }, 403);
  }

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;
  const category = body.category || '其他';

  const transaction = db.transaction(() => {
    db.prepare(
      'INSERT INTO exception_reasons (formId, reason, category, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
    ).run(formId, body.reason, category, dbUser?.name || '', now);

    db.prepare(
      'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(formId, ACTION_TYPES.ADD_EXCEPTION, `添加异常原因[${category}]：${body.reason}`, dbUser?.id || 1, dbUser?.name || '', user.role, form.status, now);

    db.prepare(
      'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
    ).run(formId, `添加异常原因[${category}]：${body.reason}`, form.status, dbUser?.name || '', now);
  });

  transaction();

  const newException = db.prepare('SELECT * FROM exception_reasons WHERE formId = ? ORDER BY createdAt DESC LIMIT 1').get(formId);
  return c.json(newException, 201);
});

exceptions.get('/:id/exceptions', (c) => {
  const db = getDb();
  const formId = parseInt(c.req.param('id'), 10);

  const rows = db.prepare('SELECT * FROM exception_reasons WHERE formId = ? ORDER BY createdAt DESC').all(formId);
  return c.json(rows);
});

export default exceptions;
