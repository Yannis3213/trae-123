import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const FRONTEND_PORT = 3005
const BACKEND_PORT = 8005

export default defineConfig({
  plugins: [react()],
  server: {
    port: FRONTEND_PORT,
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: `http://localhost:${BACKEND_PORT}`,
        changeOrigin: true
      }
    }
  }
})
