import { defineConfig } from 'vite';
import solidPlugin from 'vite-plugin-solid';
import path from 'path';

export default defineConfig({
  plugins: [solidPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@hope-ui/solid': path.resolve(__dirname, './src/hope-ui-compat.tsx'),
      '@hope-ui/core': path.resolve(__dirname, './node_modules/@hope-ui/solid'),
    },
  },
  server: {
    port: 3007,
    proxy: {
      '/api': {
        target: 'http://localhost:8007',
        changeOrigin: true,
      },
    },
  },
});
