const Koa = require('koa');
const Router = require('koa-router');
const bodyParser = require('koa-bodyparser');
const cors = require('koa-cors');
const { initDatabase } = require('./db/database');
const orderRoutes = require('./routes/orders');
const appealRoutes = require('./routes/appeals');
const userRoutes = require('./routes/users');
const logRoutes = require('./routes/logs');

const app = new Koa();
const router = new Router();

const PORT = 8004;

app.use(cors({
  origin: 'http://localhost:3004',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  headers: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

app.use(bodyParser());

app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    ctx.status = err.status || 500;
    ctx.body = {
      success: false,
      message: err.message || '服务器内部错误'
    };
    console.error(err);
  }
});

router.get('/api/health', async (ctx) => {
  ctx.body = {
    success: true,
    message: '跨境电商历史记录追溯系统 API 运行正常',
    timestamp: new Date().toISOString()
  };
});

app.use(router.routes());
app.use(router.allowedMethods());

app.use(orderRoutes.routes());
app.use(orderRoutes.allowedMethods());
app.use(appealRoutes.routes());
app.use(appealRoutes.allowedMethods());
app.use(userRoutes.routes());
app.use(userRoutes.allowedMethods());
app.use(logRoutes.routes());
app.use(logRoutes.allowedMethods());

async function start() {
  await initDatabase();
  app.listen(PORT, () => {
    console.log(`🚀 跨境电商后端服务已启动: http://localhost:${PORT}`);
  });
}

start().catch(err => {
  console.error('启动失败:', err);
  process.exit(1);
});
