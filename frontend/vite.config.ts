import { defineConfig, Plugin, ViteDevServer } from 'vite';
import { qwikCity } from '@builder.io/qwik-city/vite';
import { qwikVite } from '@builder.io/qwik/optimizer';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';

function spaDevServerPlugin(): Plugin {
  return {
    name: 'spa-dev-server',
    configureServer(server: ViteDevServer) {
      return () => {
        server.middlewares.use(async (req, res, next) => {
          try {
            const url = req.url || '/';
            if (url.startsWith('/@') || url.startsWith('/src') || url.includes('.') || url.startsWith('/node_modules')) {
              return next();
            }

            const indexHtml = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
            const transformedHtml = await server.transformIndexHtml(url, indexHtml);
            res.setHeader('Content-Type', 'text/html');
            res.setHeader('X-SPA-Fallback', 'true');
            res.statusCode = 200;
            res.end(transformedHtml);
          } catch (e) {
            next();
          }
        });
      };
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      qwikCity(),
      qwikVite({
        client: {
          input: './src/entry.spa.tsx',
        },
      }),
      tailwindcss(),
      spaDevServerPlugin(),
    ],
    server: {
      port: 3002,
    },
  };
});
