import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src')
    }
  },
  server: {
    port: 3102,
    proxy: {
      '/api': {
        target: 'http://localhost:8102',
        changeOrigin: true,
        secure: false
      }
    }
  }
});
