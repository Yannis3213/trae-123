import { defineConfig } from 'vite';
import solidPlugin from 'vite-plugin-solid';

export default defineConfig({
  plugins: [solidPlugin()],
  server: {
    port: 3108,
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: 'http://localhost:8108',
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'esnext',
  },
});
