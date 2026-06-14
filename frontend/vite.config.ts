import { defineConfig } from 'vite';
import viteReact from '@vitejs/plugin-react';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import path from 'path';

export default defineConfig({
  server: {
    port: 3008,
  },
  plugins: [
    tanstackStart({
      routesDirectory: './src/routes',
      spa: {
        enabled: true,
      },
    }),
    viteReact(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
