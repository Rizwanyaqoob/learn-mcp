import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "learn-mcp-step-04",
    // The day this step was created, in UTC. A local date ahead of UTC is
    // rejected by Cloudflare.
    compatibilityDate: "2026-12-11",
    entrypoint,
    env: {
      NOTES: bindings.kv({ id: "b221ff3e71e045a4bc26be7d59c5e031" }),
      AUTH_DB: bindings.d1({
        name: "learn-mcp-step-04-auth",
        id: "4d092c5a-4640-4995-bb39-7b9eb80df51c",
      }),
      // Set locally in .dev.vars and for the deployed Worker with
      // `cf workers secrets update BETTER_AUTH_SECRET`.
      BETTER_AUTH_SECRET: bindings.secret(),
      // A secret binding so local development can override it: `.dev.vars`
      // supplies http://localhost:<port> locally, and the deployed Worker gets
      // its own URL with `cf workers secrets update BETTER_AUTH_URL`.
      BETTER_AUTH_URL: bindings.secret(),
    },
  },
});
