import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { PORT, CORS_ORIGIN } from './config.js';
import { initSchema } from './db/schema.js';

import authRoutes from './routes/auth.js';
import policyClaimsRoutes from './routes/policy-claims.js';
import batchRoutes from './routes/batch.js';
import auditRoutes from './routes/audit.js';

initSchema();

const app = new Hono();

app.use('*', logger());
app.use('*', cors({
  origin: CORS_ORIGIN,
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}));

app.get('/', (c) => {
  return c.json({
    name: '园区招商中心-批量导入后校验政策兑现单系统',
    version: '1.0.0',
    port: PORT,
    endpoints: {
      auth: '/api/auth/*',
      policy_claims: '/api/policy-claims/*',
      batch: '/api/batch/*',
      audit: '/api/audit/*'
    },
    frontend_url: CORS_ORIGIN
  });
});

app.route('/api/auth', authRoutes);
app.route('/api/policy-claims', policyClaimsRoutes);
app.route('/api/batch', batchRoutes);
app.route('/api/audit', auditRoutes);

app.onError((err, c) => {
  console.error('API Error:', err);
  return c.json({
    error: err.message || '服务器内部错误',
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
  }, 500);
});

app.notFound((c) => {
  return c.json({ error: '接口不存在' }, 404);
});

console.log(`
========================================
园区招商中心政策兑现单系统 - 后端服务
========================================
端口: ${PORT}
CORS 白名单: ${CORS_ORIGIN}
数据库: SQLite (./data/policy_claims.db)
========================================
`);

serve({
  fetch: app.fetch,
  port: PORT
}, (info) => {
  console.log(`🚀 服务已启动: http://localhost:${info.port}`);
  console.log(`📋 API 健康检查: http://localhost:${info.port}/`);
});

export default app;
