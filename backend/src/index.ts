import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import { initDatabase } from './init-db.js';
import authRoutes from './routes/auth.js';
import orderRoutes from './routes/orders.js';
import dashboardRoutes from './routes/dashboard.js';
import { authMiddleware } from './middleware/auth.js';

const app = new Hono();

app.use('*', cors({
  origin: ['http://localhost:3002', 'http://127.0.0.1:3002'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));

initDatabase();

app.get('/api/health', (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.route('/api/auth', authRoutes);
app.route('/api/orders', orderRoutes);
app.route('/api/dashboard', dashboardRoutes);

const PORT = parseInt(process.env.PORT || '8002');

console.log(`🚀 安全整改单系统后端服务启动于 http://localhost:${PORT}`);

serve({
  fetch: app.fetch,
  port: PORT,
});
