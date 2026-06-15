export default defineNuxtConfig({
  compatibilityDate: '2024-11-01',
  devtools: { enabled: true },
  ssr: false,
  devServer: {
    port: 3007
  },
  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:8007'
    }
  },
  app: {
    head: {
      title: '广告代理公司-月底集中处理素材审核单系统'
    }
  },
  css: ['~/assets/css/main.css'],
  pages: true
})
