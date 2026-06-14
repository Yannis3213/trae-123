import Fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import { closeDatabase } from './db/index.js';
import { authMiddleware } from './middleware/auth.js';
import { recordsRoutes } from './routes/records.js';
import { authRoutes } from './routes/auth.js';

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: 'http://localhost:3106',
  credentials: true,
});

await app.register(multipart);

app.addHook('onRequest', authMiddleware);

await app.register(authRoutes);
await app.register(recordsRoutes);

app.addHook('onClose', async () => {
  closeDatabase();
});

try {
  await app.listen({ port: 8106, host: '0.0.0.0' });
  console.log('Server running on http://0.0.0.0:8106');
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
