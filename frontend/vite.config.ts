import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    tanstackStart(),
    react(),
  ],
  server: {
    port: 3007,
    proxy: {
      '/api': {
        target: 'http://localhost:8007',
        changeOrigin: true,
      },
    },
  },
})
