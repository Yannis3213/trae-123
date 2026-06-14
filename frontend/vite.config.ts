import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 3009,
    proxy: {
      '/api': {
        target: 'http://localhost:8009',
        changeOrigin: true
      }
    }
  }
});
