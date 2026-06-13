import { defineConfig, type UserConfig } from 'vite';
import { qwikVite } from '@builder.io/qwik/optimizer';
import { qwikCity } from '@builder.io/qwik-city/vite';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig((): UserConfig => {
  return {
    plugins: [qwikCity(), qwikVite(), tsconfigPaths()],
    server: {
      headers: {
        'Cache-Control': 'public, max-age=0',
      },
      port: 31010,
      strictPort: true,
      proxy: {
        '/api': {
          target: 'http://localhost:51010',
          changeOrigin: true,
          secure: false,
        },
      },
    },
    preview: {
      headers: {
        'Cache-Control': 'public, max-age=600',
      },
      port: 31010,
    },
  };
});
