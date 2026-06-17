/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#165DFF',
          50: '#E8F3FF',
          100: '#BEDAFF',
          200: '#94BFFF',
          300: '#6AA3FF',
          400: '#4080FF',
          500: '#165DFF',
          600: '#0E42D2',
          700: '#0A2BA0',
          800: '#061A6E',
          900: '#030D3C',
        },
        success: {
          DEFAULT: '#00B42A',
          50: '#E8FFEA',
          100: '#B8F2C2',
          200: '#8AE69B',
          500: '#00B42A',
          600: '#009A29',
          700: '#009A29',
        },
        warning: {
          DEFAULT: '#FF7D00',
          50: '#FFF3E8',
          100: '#FFD9BF',
          200: '#FFB380',
          500: '#FF7D00',
          600: '#D96A00',
          700: '#D96A00',
        },
        danger: {
          DEFAULT: '#F53F3F',
          50: '#FFECE8',
          100: '#FDCDC5',
          200: '#FBACA3',
          500: '#F53F3F',
          600: '#D92B2B',
          700: '#CB2634',
        },
        neutral: {
          50: '#F7F8FA',
          100: '#F2F3F5',
          200: '#E5E6EB',
          300: '#C9CDD4',
          400: '#86909C',
          500: '#4E5969',
          600: '#272E3B',
          700: '#1D2129',
        },
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      borderRadius: {
        'sm': '4px',
        'md': '4px',
        'lg': '4px',
      },
      boxShadow: {
        'card': '0 2px 8px rgba(0, 0, 0, 0.08)',
        'card-hover': '0 4px 16px rgba(0, 0, 0, 0.12)',
      },
    },
  },
  plugins: [],
};
