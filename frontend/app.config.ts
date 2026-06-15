import { defineConfig } from "@solidjs/start/config";

export default defineConfig({
  server: {
    port: 3009,
    dev: {
      port: 3009
    }
  },
  vite: {
    server: {
      port: 3009,
      proxy: {
        "/api": {
          target: "http://localhost:8009",
          changeOrigin: true
        }
      }
    }
  }
});
