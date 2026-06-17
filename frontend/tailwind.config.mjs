/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#e8edf3',
          100: '#c5d1e0',
          200: '#9fb5cc',
          300: '#7999b8',
          400: '#5c84a9',
          500: '#3f6f9a',
          600: '#356092',
          700: '#294e88',
          800: '#1e3a5f',
          900: '#152842',
        },
        accent: {
          50: '#faf4e5',
          100: '#f2e4b8',
          200: '#e9d38b',
          300: '#e0c25e',
          400: '#d4a843',
          500: '#c49530',
          600: '#a97924',
          700: '#8d5e1b',
          800: '#724414',
          900: '#572c0d',
        },
        status: {
          draft: '#9ca3af',
          submitted: '#3b82f6',
          returned: '#ef4444',
          resubmitted: '#f97316',
          completed: '#22c55e',
        },
      },
      borderRadius: {
        DEFAULT: '6px',
      },
    },
  },
  plugins: [],
};
