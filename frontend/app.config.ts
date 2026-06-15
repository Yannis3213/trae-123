import { defineConfig } from "@solidjs/start/config";

export default defineConfig({
  server: {
    port: 3008,
    strictPort: true,
  },
  vite: {
    server: {
      port: 3008,
      strictPort: true,
    },
  },
});
