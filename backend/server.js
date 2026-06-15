const Koa = require('koa');
const Router = require('koa-router');
const bodyParser = require('koa-bodyparser');
const cors = require('@koa/cors');
const config = require('./config');

const authRoutes = require('./routes/auth');
const orderRoutes = require('./routes/orders');
const importRoutes = require('./routes/import');
const auditRoutes = require('./routes/audit');

const app = new Koa();

app.use(cors({
  origin: (ctx) => {
    const allowedOrigins = [
      `http://localhost:${config.frontendPort}`,
      'http://127.0.0.1:' + config.frontendPort
    ];
    const requestOrigin = ctx.headers.origin;
    if (allowedOrigins.includes(requestOrigin)) {
      return requestOrigin;
    }
    return allowedOrigins[0];
  },
  credentials: true,
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'Accept']
}));

app.use(bodyParser({
  enableTypes: ['json', 'form'],
  jsonLimit: '10mb',
  formLimit: '10mb'
}));

app.use(async (ctx, next) => {
  const start = Date.now();
  try {
    await next();
  } catch (err) {
    ctx.status = err.status || 500;
    ctx.body = {
      code: err.code || ctx.status,
      message: err.message || '服务器内部错误'
    };
    console.error('Error:', err);
  }
  const duration = Date.now() - start;
  console.log(`${ctx.method} ${ctx.url} - ${ctx.status} - ${duration}ms`);
});

const router = new Router();

router.get('/api/health', async (ctx) => {
  ctx.body = {
    code: 200,
    message: 'OK',
    data: {
      status: 'running',
      timestamp: new Date().toISOString()
    }
  };
});

app.use(router.routes());
app.use(router.allowedMethods());
app.use(authRoutes.routes());
app.use(authRoutes.allowedMethods());
app.use(orderRoutes.routes());
app.use(orderRoutes.allowedMethods());
app.use(importRoutes.routes());
app.use(importRoutes.allowedMethods());
app.use(auditRoutes.routes());
app.use(auditRoutes.allowedMethods());

app.listen(config.port, () => {
  console.log(`\n========================================`);
  console.log(`  体育场馆器材借用单系统 - 后端服务`);
  console.log(`  端口: ${config.port}`);
  console.log(`  前端地址: http://localhost:${config.frontendPort}`);
  console.log(`  健康检查: http://localhost:${config.port}/api/health`);
  console.log(`========================================\n`);
});

module.exports = app;
