import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { tanstackVitePlugin } from "@tanstack/start/config";

export default defineConfig({
  plugins: [react(), tanstackVitePlugin()],
  server: {
    port: 3006,
    proxy: {
      "/api": {
        target: "http://localhost:8006",
        changeOrigin: true,
      },
    },
  },
});
