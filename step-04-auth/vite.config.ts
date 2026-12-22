import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [cloudflare()],
  // Better Auth and some of its dependencies import `zod/v4` while this step
  // imports `zod`. Without this alias the bundle can contain two copies of
  // Zod, which fails at runtime with "ZodLazy is not a constructor".
  resolve: {
    alias: {
      "zod/v4": "zod",
    },
  },
});
