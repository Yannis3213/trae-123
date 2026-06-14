import adapter from '@sveltejs/adapter-auto';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const FRONTEND_PORT = 3101;
const BACKEND_PORT = 8101;

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter()
		})
	],
	server: {
		port: FRONTEND_PORT,
		proxy: {
			'/api': {
				target: `http://127.0.0.1:${BACKEND_PORT}`,
				changeOrigin: true
			}
		}
	}
});
