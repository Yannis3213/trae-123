import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import { authRoutes } from './routes/auth.js';
import { orderRoutes } from './routes/orders.js';
import { batchRoutes } from './routes/batch.js';
import { auditRoutes } from './routes/audit.js';
import { ensureDb } from './db.js';

const app = new Hono();

app.use(
  '/*',
  cors({
    origin: ['http://localhost:3008'],
    allowHeaders: ['Content-Type', 'Authorization', 'X-Username', 'X-Role', 'X-Name'],
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    exposeHeaders: ['Content-Length'],
    credentials: true,
    maxAge: 600
  })
);

app.onError((err, c) => {
  console.error('[ERROR]', err);
  return c.json({ code: 500, message: err.message || '服务器内部错误' }, 500);
});

app.notFound((c) => c.json({ code: 404, message: '接口不存在' }, 404));

app.get('/health', async (c) => {
  try {
    await ensureDb();
    return c.json({ status: 'ok', timestamp: new Date().toISOString() });
  } catch (e) {
    return c.json({ status: 'error', message: e.message }, 500);
  }
});

app.route('/api/auth', authRoutes);
app.route('/api/orders', orderRoutes);
app.route('/api/batch', batchRoutes);
app.route('/api/audit', auditRoutes);

const PORT = 8008;
serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`🚀 物业服务中心后端服务启动: http://localhost:${info.port}`);
  console.log(`✅ 数据库: backend/data/inspection.db`);
  console.log(`🌐 CORS 仅允许: http://localhost:3008`);
});
