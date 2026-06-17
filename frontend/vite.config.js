import { defineConfig } from 'vite';
import solidPlugin from 'vite-plugin-solid';

export default defineConfig({
  plugins: [solidPlugin()],
  server: {
    port: 3008,
    proxy: {
      '/api': {
        target: 'http://localhost:8008',
        changeOrigin: true
      }
    }
  },
  preview: {
    port: 3008
  },
  build: {
    target: 'esnext'
  }
});
