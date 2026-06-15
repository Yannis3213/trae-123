import { defineConfig } from "$fresh/server.ts";

export default defineConfig({
  port: 3006,
  server: {
    port: 3006,
    hostname: "localhost",
  },
});
