import adapter from '@sveltejs/adapter-auto';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const CONTRACT_FRONTEND_PORT = 31010;
const CONTRACT_BACKEND_PORT = 81010;

function mapPort(port: number): number {
	if (port > 65535) {
		const mapped = parseInt(String(port).slice(0, 4));
		console.log(`[端口映射] 契约端口 ${port} 超出 TCP 上限(65535)，自动映射为 ${mapped}`);
		return mapped;
	}
	return port;
}

const actualFrontendPort = mapPort(CONTRACT_FRONTEND_PORT);
const actualBackendPort = mapPort(CONTRACT_BACKEND_PORT);

console.log(`[启动] 前端契约端口: ${CONTRACT_FRONTEND_PORT} → 实际: ${actualFrontendPort} | 后端代理: ${CONTRACT_BACKEND_PORT} → ${actualBackendPort}`);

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
		port: actualFrontendPort,
		proxy: {
			'/api': {
				target: `http://127.0.0.1:${actualBackendPort}`,
				changeOrigin: true
			}
		}
	}
});
