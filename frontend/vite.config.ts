import { defineConfig } from "vite";
import solid from "solid-start/vite";

export default defineConfig({
  plugins: [solid()],
  server: {
    port: 3008,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://localhost:8008",
        changeOrigin: true,
      },
    },
  },
});
