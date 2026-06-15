// app.config.ts
import { defineConfig } from "@tanstack/start/config";
var app_config_default = defineConfig({
  server: {
    preset: "node-server"
  },
  vite: {
    server: {
      port: 3010,
      host: true
    },
    preview: {
      port: 3010
    }
  }
});
export {
  app_config_default as default
};
