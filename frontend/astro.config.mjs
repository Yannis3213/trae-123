import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import node from '@astrojs/node';

// https://astro.build/config
export default defineConfig({
  site: 'http://localhost:8004',
  server: {
    port: 8004,
    host: true,
  },
  adapter: node({
    mode: 'standalone',
  }),
  integrations: [
    react({
      include: ['**/islands/**/*.tsx', '**/components/**/*.tsx'],
    }),
  ],
  output: 'hybrid',
  build: {
    assets: 'krc-assets',
  },
  vite: {
    define: {
      __API_BASE__: JSON.stringify('http://localhost:3004'),
    },
    ssr: {
      external: [],
    },
  },
});
