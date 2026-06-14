// app.config.ts
import { defineConfig } from "@tanstack/start/config";
import tsConfigPaths from "vite-tsconfig-paths";
var app_config_default = defineConfig({
  vite: {
    plugins: () => [tsConfigPaths()],
    server: {
      port: 3105,
      host: "0.0.0.0",
      proxy: {
        "/api": {
          target: "http://localhost:8105",
          changeOrigin: true
        }
      }
    }
  }
});
export {
  app_config_default as default
};
