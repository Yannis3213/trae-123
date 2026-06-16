import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';
import type { AuthUser } from '../middleware/auth.js';

const auditNotes = new Hono();

auditNotes.use('/*', authMiddleware);

auditNotes.post('/:id/audit-notes', async (c) => {
  const db = getDb();
  const formId = parseInt(c.req.param('id'), 10);
  const body = await c.req.json() as { note: string; status: string };
  const user = c.get('user') as AuthUser;

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(formId) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT name FROM users WHERE username = ?').get(user.username) as any;

  db.prepare(
    'INSERT INTO audit_notes (formId, note, status, createdBy, createdAt) VALUES (?, ?, ?, ?, ?)'
  ).run(formId, body.note, body.status || form.status, dbUser?.name || '', now);

  const newNote = db.prepare('SELECT * FROM audit_notes WHERE formId = ? ORDER BY createdAt DESC LIMIT 1').get(formId);
  return c.json(newNote, 201);
});

auditNotes.get('/:id/audit-notes', (c) => {
  const db = getDb();
  const formId = parseInt(c.req.param('id'), 10);

  const rows = db.prepare('SELECT * FROM audit_notes WHERE formId = ? ORDER BY createdAt DESC').all(formId);
  return c.json(rows);
});

export default auditNotes;
