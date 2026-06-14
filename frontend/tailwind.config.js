/** @type {import('tailwindcss').Config} */
export default {
  content: ["./app/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        'pv-primary': '#16a34a',
        'pv-warning': '#f59e0b',
        'pv-danger': '#ef4444',
        'pv-info': '#3b82f6',
      }
    },
  },
  plugins: [],
}
