// vite.config.ts
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
var vite_config_default = defineConfig({
  server: {
    port: 3008
  },
  plugins: [
    tanstackStart({
      rsc: {
        enabled: false
      }
    }),
    viteReact()
  ]
});
export {
  vite_config_default as default
};
