import { defineConfig } from "@tanstack/start/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  vite: {
    plugins: [react()],
    server: {
      port: 3006,
      strictPort: true,
    },
    ssr: {
      noExternal: ["@tanstack/react-router"],
    },
  },
});
