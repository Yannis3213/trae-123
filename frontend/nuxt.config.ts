export default defineNuxtConfig({
  devtools: { enabled: true },
  devServer: {
    port: 3001,
    host: '0.0.0.0',
  },
  modules: ['@nuxtjs/tailwindcss'],
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:8001/api',
    },
  },
  app: {
    head: {
      title: '养老护理院-历史记录追溯护理计划单系统',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ],
    },
  },
});
