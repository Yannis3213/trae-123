import { defineConfig } from "@solidjs/start/config";

export default defineConfig({
  server: {
    port: 3005,
    baseURL: "/",
  },
  vite: {
    server: {
      port: 3005,
      strictPort: true,
      proxy: {
        "/api": {
          target: "http://127.0.0.1:8005",
          changeOrigin: true,
        },
      },
    },
  },
  ssr: true,
});
