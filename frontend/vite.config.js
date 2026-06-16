import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3006,
    host: '0.0.0.0',
    cors: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8006',
        changeOrigin: true
      },
      '/uploads': {
        target: 'http://localhost:8006',
        changeOrigin: true
      }
    }
  }
});
