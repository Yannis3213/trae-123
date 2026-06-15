import { defineConfig } from "vinxi";
import solid from "@solidjs/start/vite";

export default defineConfig({
  server: {
    port: 3008,
    strictPort: true,
  },
  routers: [
    {
      name: "public",
      type: "static",
      dir: "./public",
    },
    {
      name: "ssr",
      type: "http",
      handler: "./src/entry-server.tsx",
      target: "server",
      plugins: () => [solid()],
    },
    {
      name: "client",
      type: "client",
      handler: "./src/entry-client.tsx",
      target: "browser",
      plugins: () => [solid()],
    },
  ],
});
