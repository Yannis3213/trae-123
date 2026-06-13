import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit()],
  server: {
    port: 31010,
    host: true
  },
  preview: {
    port: 31010,
    host: true
  }
});
