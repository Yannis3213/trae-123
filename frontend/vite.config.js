import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  server: {
    host: '0.0.0.0',
    port: 3008,
    proxy: {
      '/api': {
        target: 'http://localhost:8008',
        changeOrigin: true
      },
      '/health': {
        target: 'http://localhost:8008',
        changeOrigin: true
      }
    }
  },
  preview: {
    port: 3008
  }
});
