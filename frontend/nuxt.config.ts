export default defineNuxtConfig({
  devtools: { enabled: true },
  devServer: {
    port: 3108,
    host: 'localhost'
  },
  modules: [
    '@pinia/nuxt',
    '@nuxtjs/tailwindcss'
  ],
  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:8108/api'
    }
  },
  css: [
    '~/assets/css/main.css'
  ],
  app: {
    head: {
      title: '新能源汽车充电站-计费变更单系统',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' }
      ]
    }
  }
})
