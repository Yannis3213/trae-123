const Koa = require('koa');
const Router = require('koa-router');
const bodyParser = require('koa-bodyparser');
const cors = require('@koa/cors');

const { initDatabase } = require('./src/db');
const { PORT, FRONTEND_URL } = require('./src/common');
const authRoutes = require('./src/auth-routes');
const apiRoutes = require('./src/api-routes');

initDatabase();

const app = new Router();
app.get('/health', async (ctx) => {
  ctx.body = {
    success: true,
    service: '行政后勤中心-用品申领单处理系统',
    version: '1.0.0',
    port: PORT,
    frontend: FRONTEND_URL,
    timestamp: new Date().toISOString()
  };
});

const server = new Koa();

server.use(cors({
  origin: FRONTEND_URL,
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowHeaders: ['Content-Type', 'Authorization', 'X-User-Id'],
  credentials: true
}));

server.use(bodyParser({
  enableTypes: ['json', 'form', 'text'],
  jsonLimit: '10mb'
}));

server.use(async (ctx, next) => {
  ctx.set('X-API-Version', '1.0.0');
  const start = Date.now();
  try {
    await next();
    const ms = Date.now() - start;
    ctx.set('X-Response-Time', `${ms}ms`);
  } catch (err) {
    console.error('[ERROR]', ctx.method, ctx.url, err);
    ctx.status = err.status || 500;
    ctx.body = {
      success: false,
      message: err.message || '服务器内部错误',
      type: err.type || 'SERVER_ERROR',
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    };
  }
});

server.use(app.routes()).use(app.allowedMethods());
server.use(authRoutes.routes()).use(authRoutes.allowedMethods());
server.use(apiRoutes.routes()).use(apiRoutes.allowedMethods());

server.use(async (ctx) => {
  if (ctx.status === 404) {
    ctx.status = 404;
    ctx.body = {
      success: false,
      message: `接口不存在：${ctx.method} ${ctx.url}`
    };
  }
});

server.listen(PORT, () => {
  console.log('========================================');
  console.log('  行政后勤中心-用品申领单处理系统');
  console.log('  后端服务已启动');
  console.log(`  监听端口: http://localhost:${PORT}`);
  console.log(`  前端地址: ${FRONTEND_URL}`);
  console.log('  健康检查: /health');
  console.log('========================================');
});

module.exports = server;
