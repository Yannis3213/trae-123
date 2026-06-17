import Fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import staticPlugin from '@fastify/static';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync } from 'fs';

import './db.js';
import authRoutes from './routes/auth.js';
import complaintRoutes from './routes/complaints.js';
import importRoutes from './routes/import.js';
import attachmentRoutes from './routes/attachments.js';
import notificationRoutes from './routes/notifications.js';
import statisticsRoutes from './routes/statistics.js';
import exportRoutes from './routes/export.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: ['http://localhost:3010'],
  credentials: true,
});

await app.register(multipart, {
  limits: { fileSize: 10 * 1024 * 1024 },
});

const uploadsDir = join(__dirname, '..', 'uploads');
mkdirSync(uploadsDir, { recursive: true });

await app.register(staticPlugin, {
  root: uploadsDir,
  prefix: '/uploads/',
});

app.register(authRoutes, { prefix: '/api/auth' });
app.register(complaintRoutes, { prefix: '/api/complaints' });
app.register(importRoutes, { prefix: '/api/import' });
app.register(attachmentRoutes, { prefix: '/api/attachments' });
app.register(notificationRoutes, { prefix: '/api/notifications' });
app.register(statisticsRoutes, { prefix: '/api/statistics' });
app.register(exportRoutes, { prefix: '/api/export' });

app.get('/api/health', async () => ({ status: 'ok' }));

try {
  await app.listen({ port: 8010, host: '0.0.0.0' });
  console.log('Server running on http://localhost:8010');
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
