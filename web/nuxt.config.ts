export default defineNuxtConfig({
  compatibilityDate: '2024-04-03',
  devServer: {
    port: 3006,
    host: 'localhost'
  },
  modules: [
    '@pinia/nuxt'
  ],
  routeRules: {
    '/api/**': {
      proxy: 'http://localhost:8006/api/**'
    }
  },
  runtimeConfig: {
    public: {
      apiBase: '/api'
    }
  },
  css: [
    '~/assets/css/main.css'
  ]
})
