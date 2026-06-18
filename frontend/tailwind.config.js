/** @type {import('tailwindcss').Config} */
export default {
  content: ["./app/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        factory: {
          primary: "#1e40af",
          secondary: "#374151",
          success: "#059669",
          warning: "#d97706",
          danger: "#dc2626",
          info: "#0284c7",
        },
      },
    },
  },
  plugins: [],
};
