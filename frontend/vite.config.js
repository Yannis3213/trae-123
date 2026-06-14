import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 3105,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8105',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 3105,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
