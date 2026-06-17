import { defineConfig } from "vite";
import { TanStackStartVitePlugin } from "@tanstack/react-start/plugin/vite";

export default defineConfig({
  plugins: [TanStackStartVitePlugin()],
  server: {
    port: 3008,
    host: true,
  },
  preview: {
    port: 3008,
    host: true,
  },
});
