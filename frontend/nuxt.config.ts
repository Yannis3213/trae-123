export default defineNuxtConfig({
  devtools: { enabled: false },
  ssr: false,
  modules: [
    '@pinia/nuxt',
    '@element-plus/nuxt'
  ],
  elementPlus: {
    importStyle: 'css',
    themes: ['dark']
  },
  nitro: {
    devProxy: {
      '/api': {
        target: 'http://localhost:8008',
        changeOrigin: true
      }
    }
  },
  runtimeConfig: {
    public: {
      apiBase: '/api'
    }
  },
  app: {
    head: {
      title: 'SaaS客户成功团队-需求跟踪单系统',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' }
      ]
    }
  },
  css: [
    'element-plus/dist/index.css',
    'element-plus/theme-chalk/dark/css-vars.css',
    '~/assets/css/main.css'
  ]
})
