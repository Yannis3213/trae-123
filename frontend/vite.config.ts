import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit()],
	server: {
		port: 3104,
		proxy: {
			'/api': {
				target: 'http://localhost:8104',
				changeOrigin: true
			}
		}
	}
});
