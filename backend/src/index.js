import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import authRoutes from './routes/auth.js';
import orderRoutes from './routes/orders.js';
import { initDatabase, seedData } from './db/init.js';

const app = new Hono();

app.use('*', cors({
  origin: [
    'http://localhost:3002', 'http://127.0.0.1:3002',
    'http://localhost:3003', 'http://127.0.0.1:3003',
    'http://localhost:3004', 'http://127.0.0.1:3004'
  ],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}));

app.get('/api/health', (c) => {
  return c.json({ status: 'ok', message: '售后处理单系统运行正常' });
});

app.route('/api/auth', authRoutes);
app.route('/api/orders', orderRoutes);

initDatabase();
seedData();

const port = 8002;
console.log(`服务器启动中，端口: ${port}`);

serve({
  fetch: app.fetch,
  port
});

export default app;
