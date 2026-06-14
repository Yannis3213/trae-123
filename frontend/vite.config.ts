import { defineConfig } from 'vite';
import viteReact from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  server: {
    port: 3008,
  },
  plugins: [viteReact()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
