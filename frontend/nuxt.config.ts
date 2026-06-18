export default defineNuxtConfig({
  devtools: { enabled: true },
  ssr: false,
  nitro: {
    devProxy: {
      '/api': {
        target: 'http://localhost:8002',
        changeOrigin: true,
        prependPath: true
      }
    }
  },
  modules: ['@pinia/nuxt'],
  css: ['element-plus/dist/index.css', 'element-plus/theme-chalk/display.css'],
  build: {
    transpile: ['element-plus/es']
  },
  runtimeConfig: {
    public: {
      apiBase: '/api',
      backendUrl: 'http://localhost:8002'
    }
  },
  vite: {
    define: {
      __DEV__: process.env.NODE_ENV !== 'production'
    },
    server: {
      port: 3002,
      cors: {
        origin: ['http://localhost:3002', 'http://localhost:8002'],
        credentials: true
      }
    }
  },
  app: {
    head: {
      title: '畜牧养殖场-批量导入后校验出栏申请单系统',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' }
      ]
    }
  }
})
