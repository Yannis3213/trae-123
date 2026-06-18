import { defineConfig } from "@solidjs/start/config";

export default defineConfig({
  server: {
    port: 3005,
    strictPort: true,
  },
  vite: {
    server: {
      port: 3005,
      strictPort: true,
      proxy: {
        "/api": {
          target: "http://localhost:8005",
          changeOrigin: true,
        },
      },
    },
  },
});
