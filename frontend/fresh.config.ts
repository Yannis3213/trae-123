import { FreshContext, defineConfig } from "$fresh/server.ts";
import tailwind from "$fresh/plugins/tailwind.ts";

export default defineConfig({
  plugins: [tailwind() as any],
  server: {
    port: 3004,
  },
});
