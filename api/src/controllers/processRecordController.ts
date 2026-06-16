import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';
import type { AuthUser } from '../middleware/auth.js';
import {
  ACTION_TYPES,
  PROCESS_RECORD_ACTIONS,
  ALL_ACTION_VALUES,
  getActionDisabledReason,
} from '../utils/permissions.js';

const processRecords = new Hono();

processRecords.use('/*', authMiddleware);

processRecords.post('/:id/process-records', async (c) => {
  const db = getDb();
  const formId = parseInt(c.req.param('id'), 10);
  const body = await c.req.json() as { action: string; content: string };
  const user = c.get('user') as AuthUser;

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(formId) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  const action = body.action || ACTION_TYPES.START_PROCESS;

  if (!PROCESS_RECORD_ACTIONS.includes(action)) {
    return c.json({ error: `process-records接口不允许动作"${action}"，允许: ${PROCESS_RECORD_ACTIONS.join('/')}` }, 400);
  }

  if (!ALL_ACTION_VALUES.includes(action)) {
    return c.json({ error: `非法动作类型"${action}"` }, 400);
  }

  const reason = getActionDisabledReason(user.role, form.status, form.alertLevel, action);
  if (reason) {
    return c.json({ error: reason }, 403);
  }

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;

  const transaction = db.transaction(() => {
    db.prepare(
      'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(formId, action, body.content, dbUser?.id || 1, dbUser?.name || '', user.role, form.status, now);

    db.prepare(
      'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
    ).run(formId, `${action}：${body.content}`, form.status, dbUser?.name || '', now);
  });

  transaction();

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
