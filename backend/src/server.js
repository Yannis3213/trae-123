const fastify = require('fastify')({ logger: true });
const path = require('path');
const { initSchema, getDB } = require('./lib/db');

const PORT = 8007;
const CORS_WHITELIST = [
  'http://localhost:3007',
  'http://127.0.0.1:3007'
];

async function bootstrap() {
  await initSchema();

  fastify.register(require('@fastify/cors'), {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (CORS_WHITELIST.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
        cb(null, true);
      } else {
        cb(new Error(`CORS不允许的来源: ${origin}`), false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  });

  fastify.register(require('./routes/auth'));
  fastify.register(require('./routes/complaints'));
  fastify.register(require('./routes/batch'));
  fastify.register(require('./routes/audit'));

  fastify.get('/api/health', async (request, reply) => {
    return { status: 'ok', service: '生鲜超市-批量导入后校验投诉工单系统', port: PORT, time: new Date().toISOString() };
  });

  try {
    await fastify.listen({ port: PORT, host: '0.0.0.0' });
    console.log(`\n============================================`);
    console.log(`生鲜超市-批量导入后校验投诉工单系统 - 后端服务已启动`);
    console.log(`服务地址: http://localhost:${PORT}`);
    console.log(`健康检查: http://localhost:${PORT}/api/health`);
    console.log(`CORS 白名单: ${CORS_WHITELIST.join(', ')}`);
    console.log(`SQLite 数据库: ${path.join(__dirname, '..', 'data', 'complaint.db')}`);
    console.log(`============================================\n`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

bootstrap();
