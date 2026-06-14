/** @type {import('tailwindcss').Config} */

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    container: {
      center: true,
    },
    extend: {
      colors: {
        primary: {
          DEFAULT: '#1e3a5f',
          light: '#2a5280',
          dark: '#152c49',
        },
        gold: {
          DEFAULT: '#d4a843',
          light: '#e0bc6a',
          dark: '#b8922f',
        },
        status: {
          pending: '#94a3b8',
          transferred: '#3b82f6',
          processing: '#f59e0b',
          reviewed: '#22c55e',
          archived: '#15803d',
          returned: '#ef4444',
        },
        overdue: {
          normal: '#22c55e',
          approaching: '#f59e0b',
          overdue: '#ef4444',
        },
      },
    },
  },
  plugins: [],
};
