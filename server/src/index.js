import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import { getDb, seedDatabase } from './db/index.js';
import { authMiddleware } from './middleware/auth.js';
import requisitions from './routes/requisitions.js';
import batch from './routes/batch.js';
import audit from './routes/audit.js';
import stats from './routes/stats.js';
import inventory from './routes/inventory.js';

const app = new Hono();

app.use('*', cors({
  origin: 'http://localhost:3001',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'X-User-Id'],
}));

app.use('/api/*', authMiddleware);

app.route('/api/requisitions', requisitions);
app.route('/api/batch', batch);
app.route('/api/audit', audit);
app.route('/api/stats', stats);
app.route('/api/inventory', inventory);

app.get('/api/users/me', (c) => {
  const user = c.get('user');
  return c.json(user);
});

app.get('/api/users', (c) => {
  const db = getDb();
  const users = db.prepare('SELECT id, username, role, name FROM users').all();
  return c.json({ list: users });
});

const db = getDb();
seedDatabase(db);

const port = 8001;
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Server running on http://localhost:${info.port}`);
});
