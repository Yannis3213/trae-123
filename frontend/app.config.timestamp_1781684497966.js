// app.config.ts
import { createStartConfig } from "@tanstack/start/config";
import { defineConfig } from "vinxi";
var app_config_default = defineConfig({
  ...createStartConfig({
    tsr: {
      prefix: "/"
    },
    server: {
      preset: "node-server"
    },
    vite: {
      server: {
        port: 3008
      }
    }
  }),
  server: {
    port: 3008
  }
});
export {
  app_config_default as default
};
