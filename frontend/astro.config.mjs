import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  server: {
    port: 3009,
    host: true,
  },
  integrations: [react()],
  vite: {
    server: {
      proxy: {
        '/api': {
          target: 'http://localhost:8009',
          changeOrigin: true,
        },
      },
    },
  },
});
