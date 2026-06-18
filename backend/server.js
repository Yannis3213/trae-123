const Fastify = require('fastify');
const cors = require('@fastify/cors');
const { initDB } = require('./db/init');
const { registerAuthHook } = require('./middleware/auth');
const authRoutes = require('./routes/auth');
const orderRoutes = require('./routes/orders');
const materialRoutes = require('./routes/materials');

const fastify = Fastify({ logger: true });

const db = initDB();
fastify.decorate('db', db);

fastify.register(cors, {
  origin: 'http://localhost:3001',
});

registerAuthHook(fastify);

fastify.register(authRoutes, { prefix: '/api/auth' });
fastify.register(orderRoutes, { prefix: '/api/orders' });
fastify.register(materialRoutes, { prefix: '/api/orders' });

fastify.listen({ port: 8001, host: '0.0.0.0' }, (err, address) => {
  if (err) {
    fastify.log.error(err);
    process.exit(1);
  }
  console.log(`光伏运维工单系统后端服务已启动: ${address}`);
});
