// app.config.ts
import { defineConfig } from "@tanstack/start/config";
var app_config_default = defineConfig({
  vite: {
    server: {
      port: 3007,
      proxy: {
        "/api": {
          target: "http://localhost:8007",
          changeOrigin: true
        }
      }
    }
  }
});
export {
  app_config_default as default
};
