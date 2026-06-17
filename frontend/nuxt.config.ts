export default defineNuxtConfig({
  devtools: { enabled: true },
  devServer: {
    port: 3009
  },
  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:8009/api'
    }
  },
  css: [
    '~/assets/css/main.css'
  ],
  app: {
    head: {
      title: '行政后勤中心-用车申请单管理系统',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' }
      ]
    }
  }
})
