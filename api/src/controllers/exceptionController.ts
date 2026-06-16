import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';
import type { AuthUser } from '../middleware/auth.js';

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

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT name FROM users WHERE username = ?').get(user.username) as any;

  db.prepare(
    'INSERT INTO exception_reasons (formId, reason, category, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
  ).run(formId, body.reason, body.category || '其他', dbUser?.name || '', now);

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
