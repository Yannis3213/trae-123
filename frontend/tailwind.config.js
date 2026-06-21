/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: '#1e40af',
        'primary-dark': '#1e3a8a',
        secondary: '#64748b',
        success: '#15803d',
        warning: '#b45309',
        danger: '#b91c1c',
        info: '#0e7490',
      },
    },
  },
  plugins: [],
};
