import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';
import type { AuthUser } from '../middleware/auth.js';

const usageRecords = new Hono();

usageRecords.use('/*', authMiddleware);

usageRecords.post('/:id/usage-records', async (c) => {
  const db = getDb();
  const formId = parseInt(c.req.param('id'), 10);
  const body = await c.req.json() as { usageDate: string; usagePerson: string; usageDescription: string };
  const user = c.get('user') as AuthUser;

  if (user.role !== 'engineer') {
    return c.json({ error: '只有检测工程师可以添加使用记录' }, 403);
  }

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(formId) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  if (form.status === '已复查') {
    return c.json({ error: '已复查的校准单不能添加使用记录' }, 400);
  }

  if (form.status !== '待确认' && form.status !== '异常') {
    return c.json({ error: '只能对待确认或异常状态的校准单添加使用记录' }, 400);
  }

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT id, name FROM users WHERE username = ?').get(user.username) as any;

  const transaction = db.transaction(() => {
    db.prepare(
      'INSERT INTO usage_records (formId, usageDate, usagePerson, usageDescription, createdAt) VALUES (?, ?, ?, ?, ?)'
    ).run(formId, body.usageDate, body.usagePerson, body.usageDescription, now);

    db.prepare(
      'INSERT INTO process_records (formId, action, content, operatorId, operatorName, operatorRole, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(formId, '添加使用记录', `${body.usagePerson} 于 ${body.usageDate} 使用设备：${body.usageDescription}`, dbUser?.id || 1, dbUser?.name || '', user.role, form.status, now);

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
