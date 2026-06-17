import { defineConfig } from "@solidjs/start/config";

export default defineConfig({
  server: {
    port: 3006,
  },
  vite: {
    server: {
      port: 3006,
      proxy: {
        "/api": {
          target: "http://localhost:8006",
          changeOrigin: true,
        },
      },
    },
  },
});
