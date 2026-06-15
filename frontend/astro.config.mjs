import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  integrations: [react()],
  server: {
    port: 3007,
    host: true
  },
  vite: {
    server: {
      port: 3007,
      proxy: {
        '/api': {
          target: 'http://localhost:8007',
          changeOrigin: true
        }
      }
    }
  }
});
