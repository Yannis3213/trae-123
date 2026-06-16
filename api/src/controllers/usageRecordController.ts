import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';
import type { AuthUser } from '../middleware/auth.js';
import {
  ACTION_TYPES,
  getActionDisabledReason,
} from '../utils/permissions.js';

const usageRecords = new Hono();

usageRecords.use('/*', authMiddleware);

usageRecords.post('/:id/usage-records', async (c) => {
  const db = getDb();
  const formId = parseInt(c.req.param('id'), 10);
  const body = await c.req.json() as { usageDate: string; usagePerson: string; usageDescription: string };
  const user = c.get('user') as AuthUser;

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(formId) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  const permReason = getActionDisabledReason(user.role, form.status, form.alertLevel, ACTION_TYPES.ADD_USAGE);
  if (permReason) {
    return c.json({ error: permReason }, 403);
  }

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;

  const transaction = db.transaction(() => {
    db.prepare(
      'INSERT INTO usage_records (formId, usageDate, usagePerson, usageDescription, createdAt) VALUES (?, ?, ?, ?, ?)'
    ).run(formId, body.usageDate, body.usagePerson, body.usageDescription, now);

    db.prepare(
      'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(formId, ACTION_TYPES.ADD_USAGE, `${body.usagePerson} 于 ${body.usageDate} 使用设备：${body.usageDescription}`, dbUser?.id || 1, dbUser?.name || '', user.role, form.status, now);

    db.prepare(
      'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
    ).run(formId, `添加使用记录：${body.usagePerson} 于 ${body.usageDate} 使用`, form.status, dbUser?.name || '', now);
  });

  transaction();

  const newRecord = db.prepare('SELECT * FROM usage_records WHERE formId = ? ORDER BY createdAt DESC LIMIT 1').get(formId);
  return c.json(newRecord, 201);
});

usageRecords.get('/:id/usage-records', (c) => {
  const db = getDb();
  const formId = parseInt(c.req.param('id'), 10);

  const rows = db.prepare('SELECT * FROM usage_records WHERE formId = ? ORDER BY createdAt DESC').all(formId);
  return c.json(rows);
});

export default usageRecords;
