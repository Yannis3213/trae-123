import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  output: 'static',
  integrations: [react()],
  server: {
    port: 3006,
    host: true
  },
  vite: {
    server: {
      port: 3006,
      proxy: {
        '/api': {
          target: 'http://localhost:8006',
          changeOrigin: true
        }
      }
    }
  }
});
