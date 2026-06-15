import { defineConfig, type UserConfig } from "vite";
import { qwikVite } from "@builder.io/qwik/optimizer";
import { qwikCity } from "@builder.io/qwik-city/vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig((): UserConfig => {
  return {
    plugins: [qwikCity(), qwikVite(), tsconfigPaths()],
    server: {
      port: 3008,
      strictPort: true,
      host: "0.0.0.0",
      proxy: {
        "/api": {
          target: "http://localhost:8008",
          changeOrigin: true,
          secure: false,
        },
      },
    },
    preview: {
      port: 3008,
      strictPort: true,
      host: "0.0.0.0",
    },
  };
});
