import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import { getDb, closeDb } from './database/db.js';
import auth from './controllers/authController.js';
import users from './controllers/userController.js';
import calibration from './controllers/calibrationController.js';
import attachments from './controllers/attachmentController.js';
import usageRecords from './controllers/usageRecordController.js';
import processRecords from './controllers/processRecordController.js';
import auditNotes from './controllers/auditNoteController.js';
import exceptions from './controllers/exceptionController.js';
import queue from './controllers/queueController.js';
import stats from './controllers/statsController.js';

const app = new Hono();

app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
}));

app.get('/api/health', (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.route('/api/auth', auth);
app.route('/api/users', users);
app.route('/api/calibrations', calibration);
app.route('/api/calibrations', usageRecords);
app.route('/api/calibrations', attachments);
app.route('/api/calibrations', processRecords);
app.route('/api/calibrations', auditNotes);
app.route('/api/calibrations', exceptions);
app.route('/api/queue', queue);
app.route('/api/stats', stats);

getDb();

const port = 8009;

process.on('SIGINT', () => {
  closeDb();
  process.exit(0);
});

process.on('SIGTERM', () => {
  closeDb();
  process.exit(0);
});

serve({
  fetch: app.fetch,
  port,
});

console.log(`🚀 服务器已启动: http://localhost:${port}`);
