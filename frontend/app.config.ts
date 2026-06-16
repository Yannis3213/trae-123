import { defineConfig } from "@solidjs/start/config";

export default defineConfig({
  server: {
    port: 3006,
  },
  vite: () => ({
    server: {
      port: 3006,
    },
  }),
});
