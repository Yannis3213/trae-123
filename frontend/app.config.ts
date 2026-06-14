import { defineConfig } from "@solidjs/start/config";

export default defineConfig({
  server: {
    port: 3010,
  },
  vite: {
    server: {
      port: 3010,
      proxy: {
        "/api": {
          target: "http://localhost:8010",
          changeOrigin: true,
        },
      },
    },
  },
});
