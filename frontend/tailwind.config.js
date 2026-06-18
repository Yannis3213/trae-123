/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./app/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        water: {
          50: "#eff9ff",
          100: "#def1ff",
          200: "#b6e4ff",
          300: "#75d1ff",
          400: "#2cb8ff",
          500: "#069ef0",
          600: "#007ccc",
          700: "#0062a5",
          800: "#065388",
          900: "#0b4670",
        },
      },
    },
  },
  plugins: [],
}
