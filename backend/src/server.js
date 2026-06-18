const Fastify = require('fastify');
const cors = require('@fastify/cors');
const multipart = require('@fastify/multipart');
const { initTables } = require('./db');
const seed = require('./seed');

const authRoutes = require('./routes/auth');
const activityRoutes = require('./routes/volunteer-activities');
const registrationRoutes = require('./routes/registration-reviews');
const voucherRoutes = require('./routes/service-vouchers');
const batchImportRoutes = require('./routes/batch-import');
const auditTrailRoutes = require('./routes/audit-trail');
const attachmentRoutes = require('./routes/attachments');
const statsRoutes = require('./routes/stats');

async function start() {
  const fastify = Fastify({ logger: true });

  await fastify.register(cors, { origin: 'http://localhost:3002' });
  await fastify.register(multipart);

  await fastify.register(authRoutes);
  await fastify.register(activityRoutes);
  await fastify.register(registrationRoutes);
  await fastify.register(voucherRoutes);
  await fastify.register(batchImportRoutes);
  await fastify.register(auditTrailRoutes);
  await fastify.register(attachmentRoutes);
  await fastify.register(statsRoutes);

  initTables();
  seed();

  try {
    await fastify.listen({ port: 8002, host: '0.0.0.0' });
    console.log('服务器已启动，端口: 8002');
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

start();
