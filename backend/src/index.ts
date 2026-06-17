import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { serve } from '@hono/node-server';

import authRoutes from './routes/auth.js';
import approvalRoutes from './routes/approvals.js';
import buildApplicationRoutes from './routes/build-application.js';
import drawingReviewRoutes from './routes/drawing-review.js';
import entryReleaseRoutes from './routes/entry-release.js';
import auditRoutes from './routes/audit.js';

const app = new Hono();

app.use(logger());

app.use('*', cors({
  origin: ['http://localhost:3006', 'http://127.0.0.1:3006'],
  allowHeaders: ['Content-Type', 'Authorization'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true,
  maxAge: 86400
}));

app.get('/api/health', (c) => {
  return c.json({
    code: 0,
    message: '展会主办方-月底集中处理搭建审批单系统 API 运行正常',
    data: {
      timestamp: new Date().toISOString(),
      version: '1.0.0'
    }
  });
});

app.route('/api/auth', authRoutes);
app.route('/api/approvals', approvalRoutes);
app.route('/api/build-application', buildApplicationRoutes);
app.route('/api/drawing-review', drawingReviewRoutes);
app.route('/api/entry-release', entryReleaseRoutes);
app.route('/api/audit', auditRoutes);

app.notFound((c) => {
  return c.json({ code: 404, message: `接口不存在: ${c.req.method} ${c.req.path}` }, 404);
});

app.onError((err, c) => {
  console.error('[Server Error]', err);
  return c.json({ code: 500, message: `服务器内部错误: ${err.message || '未知异常'}` }, 500);
});

const PORT = 8006;

console.log('');
console.log('╔══════════════════════════════════════════════════════════════════╗');
console.log('║    展会主办方-月底集中处理搭建审批单系统 (Backend)               ║');
console.log('╠══════════════════════════════════════════════════════════════════╣');
console.log(`║    监听端口: ${PORT}                                                ║`);
console.log(`║    健康检查: http://localhost:${PORT}/api/health                      ║`);
console.log('║    前端地址: http://localhost:3006                                 ║');
console.log('╚══════════════════════════════════════════════════════════════════╝');
console.log('');

serve({
  fetch: app.fetch,
  port: PORT
});
