import { defineConfig } from 'vite';
import { qwikVite } from '@builder.io/qwik/optimizer';
import { qwikCity } from '@builder.io/qwik-city/vite';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig(() => {
  return {
    plugins: [qwikCity(), qwikVite(), tsconfigPaths()],
    server: {
      port: 3007,
      strictPort: true,
      proxy: {
        '/api': {
          target: 'http://localhost:8007',
          changeOrigin: true,
          secure: false,
        },
      },
    },
    preview: {
      port: 3007,
      headers: {
        'Cache-Control': 'public, max-age=600',
      },
    },
  };
});
