const Koa = require('koa');
const bodyParser = require('koa-bodyparser');
const cors = require('@koa/cors');
const { PORT, FRONTEND_ORIGIN } = require('./config');

const authRoutes = require('./routes/auth');
const consultationRoutes = require('./routes/consultation');

const app = new Koa();

app.use(cors({
  origin: FRONTEND_ORIGIN,
  credentials: true,
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization']
}));

app.use(bodyParser({
  jsonLimit: '10mb',
  formLimit: '10mb'
}));

app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    console.error('Server error:', err);
    ctx.status = err.status || 500;
    ctx.body = {
      code: ctx.status,
      message: err.message || '服务器内部错误'
    };
  }
});

app.use(authRoutes.routes()).use(authRoutes.allowedMethods());
app.use(consultationRoutes.routes()).use(consultationRoutes.allowedMethods());

app.use(async (ctx) => {
  if (ctx.path === '/') {
    ctx.body = {
      name: '三甲医院医务部-历史记录追溯会诊申请单系统 API',
      version: '1.0.0',
      status: 'running'
    };
  } else if (ctx.path === '/api/health') {
    ctx.body = { code: 200, data: { status: 'ok' } };
  }
});

app.listen(PORT, () => {
  console.log(`=========================================`);
  console.log(`  会诊申请单系统后端服务启动成功`);
  console.log(`  服务地址: http://localhost:${PORT}`);
  console.log(`  允许来源: ${FRONTEND_ORIGIN}`);
  console.log(`=========================================`);
});
