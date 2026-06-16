import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';
import type { AuthUser } from '../middleware/auth.js';

const processRecords = new Hono();

processRecords.use('/*', authMiddleware);

processRecords.post('/:id/process-records', async (c) => {
  const db = getDb();
  const formId = parseInt(c.req.param('id'), 10);
  const body = await c.req.json() as { action: string; content: string; status: string };
  const user = c.get('user') as AuthUser;

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(formId) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;

  db.prepare(
    'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(formId, body.action, body.content, dbUser?.id || 1, dbUser?.name || '', user.role, body.status || form.status, now);

  const newRecord = db.prepare('SELECT * FROM process_records WHERE formId = ? ORDER BY createdAt DESC LIMIT 1').get(formId);
  return c.json(newRecord, 201);
});

processRecords.get('/:id/process-records', (c) => {
  const db = getDb();
  const formId = parseInt(c.req.param('id'), 10);

  const rows = db.prepare('SELECT * FROM process_records WHERE formId = ? ORDER BY createdAt DESC').all(formId);
  return c.json(rows);
});

export default processRecords;
