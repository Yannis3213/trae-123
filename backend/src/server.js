const Koa = require('koa');
const Router = require('@koa/router');
const bodyParser = require('koa-bodyparser');
const cors = require('@koa/cors');
const { PORT, CORS_WHITELIST } = require('./utils/constants');
const authRouter = require('./routes/auth');
const exceptionOrdersRouter = require('./routes/exception-orders');
const batchRouter = require('./routes/batch');
const evidenceRouter = require('./routes/evidence');

const app = new Koa();
const router = new Router();

app.use(cors({
  origin: function (ctx) {
    const origin = ctx.request.headers.origin;
    if (CORS_WHITELIST.includes(origin) || !origin) {
      return origin || '*';
    }
    return CORS_WHITELIST[0];
  },
  credentials: true,
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowHeaders: ['Content-Type', 'Authorization', 'Accept']
}));

app.use(bodyParser({
  enableTypes: ['json'],
  jsonLimit: '10mb'
}));

app.use(async (ctx, next) => {
  const start = Date.now();
  try {
    await next();
  } catch (error) {
    ctx.status = error.status || 500;
    ctx.body = {
      error: error.message || '服务器内部错误',
      details: error.details || null
    };
  }
  const duration = Date.now() - start;
  console.log(`${ctx.method} ${ctx.url} - ${ctx.status} - ${duration}ms`);
});

router.get('/api/health', async (ctx) => {
  ctx.body = {
    status: 'ok',
    service: 'freight-exception-backend',
    port: PORT,
    timestamp: new Date().toISOString()
  };
});

app.use(router.routes());
app.use(router.allowedMethods());
app.use(authRouter.routes());
app.use(authRouter.allowedMethods());
app.use(exceptionOrdersRouter.routes());
app.use(exceptionOrdersRouter.allowedMethods());
app.use(batchRouter.routes());
app.use(batchRouter.allowedMethods());
app.use(evidenceRouter.routes());
app.use(evidenceRouter.allowedMethods());

app.use(async (ctx) => {
  ctx.status = 404;
  ctx.body = { error: '接口不存在' };
});

app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║   货运物流公司-月底集中处理运输异常单系统 - 后端服务          ║
║                                                              ║
║   服务地址: http://localhost:${PORT}                           ║
║   健康检查: http://localhost:${PORT}/api/health                ║
║   前端地址: http://localhost:3008                             ║
║                                                              ║
║   服务已启动，等待连接...                                     ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
  `);
});
