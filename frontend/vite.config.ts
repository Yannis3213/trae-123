import { defineConfig, type UserConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { qwikVite } from '@builder.io/qwik/optimizer';
import { qwikCity } from '@builder.io/qwik-city/vite';

export default defineConfig((): UserConfig => {
  return {
    plugins: [qwikCity(), qwikVite(), tsconfigPaths()],
    server: {
      host: '0.0.0.0',
      port: 3008,
      proxy: {
        '/api': {
          target: 'http://localhost:8008',
          changeOrigin: true,
        },
        '/media': {
          target: 'http://localhost:8008',
          changeOrigin: true,
        },
      },
    },
    preview: {
      headers: {
        'Cache-Control': 'public, max-age=600',
      },
    },
  };
});
