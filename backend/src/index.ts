import { serve } from '@hono/node-server';
import app from './routes.js';

const port = 8001;
console.log(`Starting server on port ${port}...`);
console.log(`CORS allowed origin: http://localhost:3001`);

serve({
  fetch: app.fetch,
  port,
});
