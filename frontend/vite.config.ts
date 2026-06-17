import { defineConfig } from 'vite';
import { qwikCity } from '@builder.io/qwik-city/vite';
import { qwikVite } from '@builder.io/qwik/optimizer';
import path from 'path';

export default defineConfig(() => {
  return {
    plugins: [
      qwikCity(),
      qwikVite(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 3009,
      host: true,
      proxy: {
        '/api': {
          target: 'http://localhost:8009',
          changeOrigin: true,
        },
      },
    },
    preview: {
      port: 3009,
    },
  };
});
