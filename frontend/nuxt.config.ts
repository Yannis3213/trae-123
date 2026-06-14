export default defineNuxtConfig({
  devServer: {
    port: 3104
  },
  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:8104/api'
    }
  },
  app: {
    head: {
      title: '小贷公司-批量导入后校验展期申请系统',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' }
      ]
    }
  },
  css: ['~/assets/css/main.css'],
  compatibilityDate: '2026-06-14'
})
