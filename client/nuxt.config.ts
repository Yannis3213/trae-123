export default defineNuxtConfig({
  devServer: {
    port: 3004
  },
  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:8004/api/v1'
    }
  },
  modules: [
    '@pinia/nuxt',
    '@nuxtjs/tailwindcss'
  ],
  css: [
    '~/assets/css/main.css'
  ],
  tailwindcss: {
    config: {
      theme: {
        extend: {
          colors: {
            primary: {
              DEFAULT: '#1E3A5F',
              50: '#E8EDF4',
              100: '#C5D1E3',
              200: '#8FA3C7',
              300: '#5975AB',
              400: '#3A5A82',
              500: '#1E3A5F',
              600: '#182E4C',
              700: '#122239',
              800: '#0C1626',
              900: '#060A13'
            },
            accent: {
              DEFAULT: '#D97706',
              light: '#F59E0B',
              dark: '#B45309'
            },
            status: {
              pending: '#D97706',
              reviewing: '#2563EB',
              completed: '#059669'
            },
            expiry: {
              normal: '#059669',
              warning: '#EA580C',
              overdue: '#DC2626'
            }
          },
          fontFamily: {
            sans: ['Noto Sans SC', 'sans-serif']
          }
        }
      }
    }
  },
  app: {
    head: {
      title: '导游派单系统',
      link: [
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700&display=swap'
        }
      ]
    }
  }
})
