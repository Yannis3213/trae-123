import Fastify from 'fastify';
import cors from '@fastify/cors';
import { getDb, initSchema } from './db.js';
import { authMiddleware } from './middleware/auth.js';
import usersRoutes from './routes/users.js';
import followupRoutes from './routes/followup.js';

const PORT = 8010;
const CORS_WHITELIST = ['http://localhost:3010', 'http://127.0.0.1:3010'];

const fastify = Fastify({ logger: true });

fastify.register(cors, {
  origin: (origin, cb) => {
    if (!origin || CORS_WHITELIST.includes(origin)) {
      cb(null, true);
    } else {
      cb(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  allowedHeaders: ['Content-Type', 'x-auth-token'],
});

const db = getDb();
initSchema(db);
db.close();

fastify.get('/health', async () => {
  return { status: 'ok', port: PORT };
});

fastify.register(async (instance) => {
  instance.addHook('preHandler', authMiddleware);
  instance.register(usersRoutes, { prefix: '/api/users' });
  instance.register(followupRoutes, { prefix: '/api/followup' });
});

fastify.post('/api/login', async (request, reply) => {
  const { token } = request.body || {};
  if (!token) {
    reply.code(400).send({ error: '缺少 token' });
    return;
  }
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE token = ?').get(token);
  db.close();
  if (!user) {
    reply.code(401).send({ error: 'token 无效' });
    return;
  }
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    token: user.token,
  };
});

try {
  await fastify.listen({ port: PORT, host: '0.0.0.0' });
  console.log(`Backend server running on port ${PORT}`);
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}
