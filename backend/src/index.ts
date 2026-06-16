import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDatabase } from './db/init.js';
import { authRouter } from './routes/auth.js';
import { ordersRouter } from './routes/orders.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '../data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

initDatabase();

const app = new Hono();

app.use('*', cors({
  origin: ['http://localhost:3010'],
  allowHeaders: ['Content-Type', 'Authorization'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true,
}));

app.get('/api/health', (c) => {
  return c.json({ success: true, message: '家政服务平台 API 运行正常' });
});

app.route('/api/auth', authRouter);
app.route('/api/orders', ordersRouter);

app.notFound((c) => {
  return c.json({ success: false, message: '接口不存在' }, 404);
});

const port = 8010;
console.log(`🚀 家政服务平台后端服务启动中...`);
console.log(`📍 服务地址: http://localhost:${port}`);
console.log(`📊 健康检查: http://localhost:${port}/api/health`);

serve({
  fetch: app.fetch,
  port,
});
