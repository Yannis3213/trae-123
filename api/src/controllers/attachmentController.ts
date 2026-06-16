import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';
import type { AuthUser } from '../middleware/auth.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_DIR = path.resolve(__dirname, '../../../data/uploads');

const attachments = new Hono();

attachments.use('/*', authMiddleware);

attachments.post('/:id/attachments', async (c) => {
  const db = getDb();
  const formId = parseInt(c.req.param('id'), 10);
  const user = c.get('user') as AuthUser;

  const form = db.prepare('SELECT * FROM calibration_forms WHERE id = ?').get(formId) as any;
  if (!form) {
    return c.json({ error: '校准单不存在' }, 404);
  }

  const body = await c.req.parseBody();
  const file = body['file'];

  if (!file || !(file instanceof File)) {
    return c.json({ error: '请上传文件' }, 400);
  }

  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const timestamp = Date.now();
  const savedName = `${formId}_${timestamp}_${file.name}`;
  const filePath = path.join(UPLOAD_DIR, savedName);

  fs.writeFileSync(filePath, buffer);

  const now = new Date().toISOString();
  const dbUser = db.prepare('SELECT name FROM users WHERE username = ?').get(user.username) as any;

  db.prepare(
    'INSERT INTO attachments (formId, filename, fileType, filePath, uploadedBy, uploadedAt) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(formId, file.name, file.type || 'application/octet-stream', filePath, dbUser?.name || '', now);

  const newAttachment = db.prepare('SELECT * FROM attachments WHERE formId = ? ORDER BY uploadedAt DESC LIMIT 1').get(formId);
  return c.json(newAttachment, 201);
});

attachments.get('/:id/attachments', (c) => {
  const db = getDb();
  const formId = parseInt(c.req.param('id'), 10);

  const rows = db.prepare('SELECT * FROM attachments WHERE formId = ? ORDER BY uploadedAt DESC').all(formId);
  return c.json(rows);
});

export default attachments;
