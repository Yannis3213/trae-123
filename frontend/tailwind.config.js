/** @type {import('tailwindcss').Config} */
export default {
  content: ["./app/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        'status-pending-submit': '#9CA3AF',
        'status-pending-verify': '#3B82F6',
        'status-vet-pass': '#8B5CF6',
        'status-pending-confirm': '#F97316',
        'status-confirm-pass': '#22C55E',
        'status-reject': '#EF4444',
        'status-abnormal': '#DC2626',
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-in-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
    },
  },
  plugins: [],
};
