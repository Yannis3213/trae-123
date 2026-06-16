import fastify from 'fastify';
import cors from '@fastify/cors';
import { initDb } from './db/index.js';
import { authRoutes } from './routes/auth.js';
import { requisitionRoutes } from './routes/requisitions.js';
import { inventoryRoutes } from './routes/inventory.js';

const PORT = 8007;

async function main() {
  const app = fastify({ logger: true });

  await app.register(cors, {
    origin: 'http://localhost:3007',
    credentials: true,
  });

  await initDb();

  await app.register(authRoutes);
  await app.register(requisitionRoutes);
  await app.register(inventoryRoutes);

  app.get('/api/health', async () => {
    return { status: 'ok', service: 'clinic-consumable-backend' };
  });

  try {
    await app.listen({ port: PORT, host: '0.0.0.0' });
    console.log(`🚀 后端服务已启动: http://localhost:${PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
