const Koa = require('koa');
const Router = require('koa-router');
const { koaBody } = require('koa-body');
const cors = require('@koa/cors');
const path = require('path');
const fs = require('fs');
const { getDB, saveDatabase } = require('./db');

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const app = new Koa();
const router = new Router({ prefix: '/api' });

app.use(cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'x-user-id', 'x-user-role']
}));

app.use(koaBody({
  multipart: true,
  formidable: {
    uploadDir: uploadDir,
    keepExtensions: true,
    maxFileSize: 20 * 1024 * 1024
  },
  jsonLimit: '10mb',
  formLimit: '10mb'
}));

app.use(async (ctx, next) => {
  const userId = ctx.headers['x-user-id'];
  const userRole = ctx.headers['x-user-role'];
  ctx.state.userId = userId ? parseInt(userId) : null;
  ctx.state.userRole = userRole || null;
  ctx.state.db = await getDB();
  await next();
});

app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    console.error(err);
    ctx.status = err.status || 500;
    ctx.body = {
      success: false,
      message: err.message || '服务器内部错误'
    };
  }
});

const authRoutes = require('./routes/auth');
const requisitionRoutes = require('./routes/requisitions');
const textbookRoutes = require('./routes/textbooks');
const userRoutes = require('./routes/users');
const importRoutes = require('./routes/import');
const statsRoutes = require('./routes/stats');

router.use('/auth', authRoutes.routes());
router.use('/requisitions', requisitionRoutes.routes());
router.use('/textbooks', textbookRoutes.routes());
router.use('/users', userRoutes.routes());
router.use('/import', importRoutes.routes());
router.use('/stats', statsRoutes.routes());

app.use(router.routes());
app.use(router.allowedMethods());

const PORT = process.env.PORT || 8009;

async function startServer() {
  await getDB();
  app.listen(PORT, () => {
    console.log(`K12教材领用系统后端服务已启动，端口: ${PORT}`);
    console.log(`API 地址: http://localhost:${PORT}/api`);
  });
}

startServer();
