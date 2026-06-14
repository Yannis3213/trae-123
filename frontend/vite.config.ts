import { defineConfig } from 'vite';
import { qwikVite } from '@builder.io/qwik/optimizer';
import { qwikCity } from '@builder.io/qwik-city/vite';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig(() => {
  return {
    plugins: [qwikCity(), qwikVite(), tsconfigPaths()],
    server: {
      port: 3010,
      strictPort: true,
      proxy: {
        '/api': {
          target: 'http://localhost:8010',
          changeOrigin: true,
        },
      },
    },
    preview: {
      port: 3010,
      strictPort: true,
    },
    dev: {
      port: 3010,
      strictPort: true,
    },
  };
});
