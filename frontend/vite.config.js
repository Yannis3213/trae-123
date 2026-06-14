import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 3006,
    proxy: {
      '/api': {
        target: 'http://localhost:8006',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:8006',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
});
