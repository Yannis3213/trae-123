import { defineConfig } from "@solidjs/start/config";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  server: {
    port: 3101,
    dev: {
      cors: {
        origin: ["http://localhost:8101"],
        credentials: true
      }
    }
  },
  vite: {
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url))
      }
    },
    server: {
      port: 3101,
      proxy: {
        "/api": {
          target: "http://localhost:8101",
          changeOrigin: true
        }
      }
    }
  }
});
