/** @type {import('tailwindcss').Config} */
export default {
	content: ['./src/**/*.{html,js,svelte,ts}'],
	theme: {
		extend: {
			colors: {
				primary: {
					DEFAULT: '#1a365d',
					50: '#e8edf5',
					100: '#c5d1e6',
					200: '#9fb0d4',
					300: '#798ec1',
					400: '#5c74b3',
					500: '#3f5aa5',
					600: '#354e99',
					700: '#293f8a',
					800: '#1e317c',
					900: '#1a365d'
				},
				accent: {
					DEFAULT: '#d69e2e',
					light: '#f6e05e',
					dark: '#b7791f'
				},
				status: {
					pending: '#ed8936',
					review: '#4299e1',
					completed: '#48bb78'
				},
				surface: {
					bg: '#f7fafc',
					border: '#e2e8f0',
					text: '#2d3748',
					muted: '#718096'
				}
			},
			fontFamily: {
				sans: ['"Noto Sans SC"', '"PingFang SC"', '"Microsoft YaHei"', 'sans-serif']
			},
			borderRadius: {
				btn: '6px'
			}
		}
	},
	plugins: []
};
