// ILLUSTRATIVE BAD EXAMPLE — not imported by the server, and deliberately
// excluded from typecheck/build (see the `include` list in tsconfig.json; this
// file lives at the step root, not under src/ or test/). It exists only to
// support the Step 02 "bad vs good tool design" comparison in TOOL-DESIGN.md.
//
// Compare it with the real `create_note` tool in src/index.ts.
//
// What is wrong with this tool, on purpose:
//   - Vague, overloaded name ("manage") that does not match how users talk.
//   - No description, so the model has nothing to decide when to call it.
//   - Loose schema: an unconstrained `action` string plus `z.any()`, so bad
//     calls are accepted instead of failing early and clearly.
//   - No annotations, so the host cannot tell reads from writes or warn before
//     a destructive action.
//   - No structured output; only a vague "ok" the model and a UI cannot use.
//   - Re-throws the raw error, giving the model an opaque failure it cannot
//     recover from.

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export function registerBadNotesTool(server: McpServer): void {
  server.registerTool(
    "manage",
    {
      inputSchema: z.object({
        action: z.string(),
        anything: z.any(),
      }),
    },
    async () => {
      try {
        return { content: [{ type: "text", text: "ok" }] };
      } catch (error) {
        throw error;
      }
    },
  );
}
