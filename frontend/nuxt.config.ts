export default defineNuxtConfig({
  compatibilityDate: '2026-06-19',
  devtools: { enabled: true },
  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:8001'
    }
  },
  devServer: {
    port: 3001
  },
  css: ['~/assets/css/main.css']
})
