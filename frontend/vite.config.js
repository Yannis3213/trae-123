import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    port: 3010,
    proxy: {
      '/api': {
        target: 'http://localhost:8010',
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: 'dist'
  }
})
