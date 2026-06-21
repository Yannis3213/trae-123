const Koa = require('koa');
const bodyParser = require('koa-bodyparser');
const cors = require('@koa/cors');
const { PORT, FRONTEND_ORIGIN } = require('./config');
const db = require('./db');

const authRoutes = require('./routes/auth');
const consultationRoutes = require('./routes/consultation');

function getPragmaTableInfo(tableName) {
  try {
    return db.prepare(`PRAGMA table_info(${tableName})`).all() || [];
  } catch (e) {
    return [];
  }
}

function getPragmaIndexList(tableName) {
  try {
    return db.prepare(`PRAGMA index_list(${tableName})`).all() || [];
  } catch (e) {
    return [];
  }
}

function ensureSchema() {
  const cols = getPragmaTableInfo('consultation_forms').map(c => c.name);
  if (!cols.includes('current_handler_name')) {
    try {
      db.prepare("ALTER TABLE consultation_forms ADD COLUMN current_handler_name TEXT DEFAULT ''").run();
      console.log('[Schema Upgrade] 已添加 consultation_forms.current_handler_name 列');
    } catch (e) {
      console.log('[Schema] current_handler_name 列添加跳过:', e.message);
    }
  }
  const idx = getPragmaIndexList('consultation_forms').map(i => i.name);
  if (!idx.includes('idx_forms_handler_name')) {
    try {
      db.prepare("CREATE INDEX idx_forms_handler_name ON consultation_forms(current_handler_name)").run();
    } catch (e) {
      console.log('[Schema] 索引创建跳过:', e.message);
    }
  }
  console.log('[Schema] 数据库结构检查完成');
}

async function start() {
  await db.initDB();
  ensureSchema();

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
}

start().catch(e => {
  console.error('服务启动失败:', e);
  process.exit(1);
});
