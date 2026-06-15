import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 3009,
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: 'http://localhost:8009',
        changeOrigin: true
      }
    }
  },
  preview: {
    port: 3009,
    host: '0.0.0.0'
  }
})
