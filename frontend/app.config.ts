import { defineConfig } from "@solidjs/start/config";

export default defineConfig({
  server: {
    port: 3006,
    preset: "node-server",
  },
  nitro: {
    compatibilityDate: "2026-06-18",
  },
});
