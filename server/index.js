const fastify = require("fastify")({ logger: true });
const cors = require("@fastify/cors");

const authRoutes = require("./routes/auth");
const renewalTaskRoutes = require("./routes/renewal-tasks");
const batchImportRoutes = require("./routes/batch-import");
const auditTrailRoutes = require("./routes/audit-trail");
const statisticsRoutes = require("./routes/statistics");

async function start() {
  await fastify.register(cors, {
    origin: ["http://localhost:3003", "http://127.0.0.1:3003"],
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  });

  fastify.register(authRoutes);
  fastify.register(renewalTaskRoutes);
  fastify.register(batchImportRoutes);
  fastify.register(auditTrailRoutes);
  fastify.register(statisticsRoutes);

  fastify.get("/api/health", async () => ({ status: "ok", service: "社区健身房续费任务API" }));

  const PORT = 8003;
  try {
    await fastify.listen({ port: PORT, host: "0.0.0.0" });
    console.log(`续费任务API服务已启动: http://localhost:${PORT}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

start();
