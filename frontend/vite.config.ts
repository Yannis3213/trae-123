import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'

export default defineConfig({
  plugins: [
    tanstackStart({
      srcDirectory: '.',
      router: {
        entry: 'src/router.tsx',
        routesDirectory: 'app/routes',
        generatedRouteTree: 'app/routeTree.gen.ts',
        rootRouteFile: '__root.tsx',
      },
      client: {
        entry: 'app/client.tsx',
      },
    }),
  ],
  server: {
    port: 3006,
    host: '0.0.0.0',
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8006',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:8006',
        changeOrigin: true,
      },
    },
  },
})
