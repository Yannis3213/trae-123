import { defineConfig } from '@tanstack/react-start/config';

export default defineConfig({
  vite: {
    server: {
      port: 3006,
      strictPort: true,
      proxy: {
        '/api': {
          target: 'http://localhost:8006',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  },
});
