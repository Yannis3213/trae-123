/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      colors: {
        primary: '#3D5A3E',
        'primary-light': '#4E7350',
        'primary-dark': '#2E4430',
        accent: '#D4A843',
        'accent-light': '#E0BD6A',
        'accent-dark': '#B8902E',
        background: '#F5F0E8',
        'bg-card': '#FFFFFF',
        'text-primary': '#5C3D2E',
        'text-secondary': '#8B7355',
        'status-pending': '#D4A843',
        'status-failed': '#DC2626',
        'status-complete': '#16A34A',
        'status-archived': '#9CA3AF',
      },
      animation: {
        'pulse-overdue': 'pulse-overdue 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        'pulse-overdue': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.5' },
        },
      },
    },
  },
  plugins: [],
};
