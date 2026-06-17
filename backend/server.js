import Fastify from 'fastify';
import cors from '@fastify/cors';
import { authenticate, requireRoles } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import formRoutes from './routes/forms.js';
import db from './database.js';
import { seedData } from './seed.js';

const fastify = Fastify({ logger: true });

fastify.register(cors, {
  origin: ['http://localhost:3010', 'http://127.0.0.1:3010'],
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type'],
  credentials: true
});

fastify.decorate('authenticate', authenticate);
fastify.decorate('requireRoles', requireRoles);

fastify.register(authRoutes, { prefix: '/api/auth' });
fastify.register(formRoutes, { prefix: '/api/forms' });

fastify.get('/api/health', async () => {
  return { status: 'ok', service: 'xiaodai-mortgage-backend' };
});

const start = async () => {
  try {
    await db.initTables();
    await seedData();
    await fastify.listen({ port: 8010, host: '0.0.0.0' });
    console.log('小贷公司抵押资料单系统后端服务已启动');
    console.log('服务地址: http://localhost:8010');
    console.log('API文档: GET /api/health');
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
