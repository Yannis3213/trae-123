import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import tsConfigPaths from 'vite-tsconfig-paths'
import { readFileSync } from 'fs'
import { resolve } from 'path'

const portsConfig = JSON.parse(
  readFileSync(resolve(__dirname, '../ports-config.json'), 'utf-8')
)

export default defineConfig({
  server: {
    port: portsConfig.frontend.port,
  },
  define: {
    'import.meta.env.VITE_BACKEND_PORT': JSON.stringify(portsConfig.backend.port),
    'import.meta.env.VITE_BACKEND_HOST': JSON.stringify(portsConfig.frontend.host),
    'import.meta.env.VITE_BACKEND_SCHEMA': JSON.stringify(portsConfig.backend.schema),
    'import.meta.env.VITE_FRONTEND_PORT': JSON.stringify(portsConfig.frontend.port),
  },
  plugins: [
    tanstackStart(),
    viteReact(),
    tailwindcss(),
    tsConfigPaths({
      projects: ['./tsconfig.json'],
    }),
  ],
})
