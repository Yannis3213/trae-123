/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './components/**/*.{js,vue,ts}',
    './layouts/**/*.vue',
    './pages/**/*.vue',
    './plugins/**/*.{js,ts}',
    './app.vue',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#1B4332',
          light: '#2D6A4F',
          dark: '#0B2218',
          50: '#E8F5EE',
        },
        secondary: {
          DEFAULT: '#FAF3E0',
          dark: '#F0E6C8',
        },
        accent: {
          DEFAULT: '#E76F51',
          light: '#F4A261',
          dark: '#C85A3E',
        },
        pending: '#F59E0B',
        approved: '#10B981',
        synced: '#6366F1',
      },
      fontFamily: {
        serif: ['Noto Serif SC', 'serif'],
        sans: ['Noto Sans SC', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
