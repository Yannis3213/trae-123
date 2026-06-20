/** @type {import('tailwindcss').Config} */

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,vue}"],
  theme: {
    container: {
      center: true,
    },
    extend: {
      colors: {
        primary: {
          DEFAULT: '#1B2A4A',
          light: '#2D4A7A',
          dark: '#0F1A2E',
        },
        accent: {
          DEFAULT: '#E8913A',
          light: '#F0A85C',
          dark: '#C47A2E',
        },
        success: {
          DEFAULT: '#2D6A4F',
          light: '#40916C',
          dark: '#1B4332',
        },
      },
    },
  },
  plugins: [],
};
