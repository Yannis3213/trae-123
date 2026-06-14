// app.config.ts
import { defineConfig } from "@tanstack/react-start/config";
var app_config_default = defineConfig({
  server: {
    port: 3008
  },
  vite: {
    server: {
      port: 3008
    }
  }
});
export {
  app_config_default as default
};
