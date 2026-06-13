import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'

const FRONTEND_PORT = 3105
const BACKEND_PORT = 8105

export default defineConfig({
  plugins: [preact()],
  server: {
    port: FRONTEND_PORT,
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: `http://localhost:${BACKEND_PORT}`,
        changeOrigin: true
      }
    }
  },
  preview: {
    port: FRONTEND_PORT
  }
})
