import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 3007,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8007',
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'es2020',
  },
});
