import { defineConfig } from 'vite';
import angular from '@analogjs/vite-plugin-angular';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export default defineConfig(({ mode }) => ({
  plugins: [
    angular({
      tsconfig: resolve(__dirname, 'tsconfig.app.json'),
    }),
  ],
  server: {
    port: 3005,
    host: '0.0.0.0',
    cors: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8005',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  preview: {
    port: 3005,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    target: 'es2022',
  },
  resolve: {
    mainFields: ['module', 'browser', 'main'],
  },
  define: {
    'import.meta.vitest': 'undefined',
    'process.env.NODE_ENV': JSON.stringify(mode),
  },
  optimizeDeps: {
    include: [
      '@angular/core',
      '@angular/common',
      '@angular/common/http',
      '@angular/forms',
      '@angular/platform-browser',
      '@angular/platform-browser/animations',
      '@angular/router',
      'rxjs',
      'zone.js',
    ],
  },
}));
