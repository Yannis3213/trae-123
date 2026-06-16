import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  integrations: [react()],
  server: {
    port: 3009,
    host: true,
  },
  site: 'http://localhost:3009',
});
