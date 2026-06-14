import Fastify from 'fastify';
import cors from '@fastify/cors';
import { initDB } from './db.js';
import userRoutes from './routes/users.js';
import orderRoutes from './routes/orders.js';
import attachmentRoutes from './routes/attachments.js';
import auditRoutes from './routes/audit.js';

const PORT = 8109;
const FRONTEND_PORT = 3109;

const fastify = Fastify({
  logger: true
});

fastify.register(cors, {
  origin: [
    `http://localhost:${FRONTEND_PORT}`,
    `http://127.0.0.1:${FRONTEND_PORT}`,
    'http://localhost:3109',
    'http://127.0.0.1:3109'
  ],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true
});

fastify.get('/api/health', async (request, reply) => {
  return {
    code: 0,
    message: 'ok',
    data: {
      server: 'inspection-backend',
      version: '1.0.0',
      port: PORT
    }
  };
});

fastify.register(userRoutes, { prefix: '/api' });
fastify.register(orderRoutes, { prefix: '/api' });
fastify.register(attachmentRoutes, { prefix: '/api' });
fastify.register(auditRoutes, { prefix: '/api' });

const start = async () => {
  try {
    initDB();
    console.log('Database initialized');

    await fastify.listen({ port: PORT, host: '0.0.0.0' });
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Frontend allowed on port ${FRONTEND_PORT}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
