/** @type {import('tailwindcss').Config} */
export default {
  content: ["./app/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#eff6ff',
          100: '#dbeafe',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
        },
        status: {
          draft: '#6b7280',
          supplement: '#f59e0b',
          pending: '#3b82f6',
          archived: '#10b981',
          overdue: '#ef4444',
          warning: '#f97316'
        }
      }
    },
  },
  plugins: [],
};
