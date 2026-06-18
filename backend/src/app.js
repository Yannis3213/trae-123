const Koa = require('koa');
const Router = require('koa-router');
const bodyParser = require('koa-bodyparser');
const cors = require('@koa/cors');
const path = require('path');
const fs = require('fs');

const dbModule = require('./config/database');
const { initDatabase, seedDemoUsers, seedDemoOrders } = require('./scripts/init-db');

async function bootstrap() {
  await dbModule.ready();
  initDatabase();
  seedDemoUsers();
  seedDemoOrders();

  const usersRouter = require('./routes/users');
  const ordersRouter = require('./routes/orders');
  const importsRouter = require('./routes/imports');
  const auditRouter = require('./routes/audit');

  const app = new Koa();

  app.use(cors({
    origin: (ctx) => {
      const allowedOrigins = [
        'http://localhost:3005',
        'http://127.0.0.1:3005'
      ];
      const origin = ctx.request.header.origin;
      if (allowedOrigins.includes(origin) || !origin) {
        return origin || '*';
      }
      return allowedOrigins[0];
    },
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'X-User-Id', 'X-Username']
  }));

  app.use(bodyParser({
    enableTypes: ['json'],
    jsonLimit: '50mb'
  }));

  app.use(async (ctx, next) => {
    const start = Date.now();
    try {
      await next();
      const ms = Date.now() - start;
      ctx.set('X-Response-Time', `${ms}ms`);
    } catch (err) {
      console.error('[Server Error]', err);
      ctx.status = err.status || 500;
      ctx.body = {
        code: ctx.status,
        message: err.message || '服务器内部错误',
        error: process.env.NODE_ENV === 'development' ? err.stack : undefined
      };
    }
  });

  const mainRouter = new Router();

  mainRouter.get('/api/health', async (ctx) => {
    ctx.body = {
      code: 200,
      data: {
        status: 'ok',
        timestamp: new Date().toISOString(),
        service: '产业园物业-装修施工单校验系统后端'
      }
    };
  });

  app.use(mainRouter.routes());
  app.use(mainRouter.allowedMethods());
  app.use(usersRouter.routes());
  app.use(usersRouter.allowedMethods());
  app.use(ordersRouter.routes());
  app.use(ordersRouter.allowedMethods());
  app.use(importsRouter.routes());
  app.use(importsRouter.allowedMethods());
  app.use(auditRouter.routes());
  app.use(auditRouter.allowedMethods());

  const PORT = 8005;
  app.listen(PORT, () => {
    console.log('========================================');
    console.log('  产业园物业-装修施工单校验系统 后端');
    console.log('  服务已启动: http://localhost:' + PORT);
    console.log('  API前缀: /api');
    console.log('========================================');
  });

  return app;
}

module.exports = bootstrap();
