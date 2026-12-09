# Tool design: a bad tool vs a good one (Step 02)

This short comparison supports "Build it with Claude Code" step 6 for Step 02. The deliberately bad tool is in [`bad-tools.example.ts`](./bad-tools.example.ts) (an illustrative file that is **not** imported by the server and is excluded from the build). The good version is the real `create_note` tool in [`src/index.ts`](./src/index.ts).

The model never reads our code. It chooses and calls a tool only from its **name**, **description** and **input schema**, and the host uses **annotations** to decide what to confirm. So these are the whole interface.

## The bad tool

```ts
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
```

## The good tool

```ts
server.registerTool(
  "create_note",
  {
    description:
      "Create and store a new account note from the given text. Use when the user wants to save something worth remembering, such as a call summary or a follow-up. Returns the new note's id. Each call creates a new note, so it is not idempotent.",
    inputSchema: createNoteInputSchema, // z.object({ text: z.string().trim().min(1).max(5000) })
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  },
  async ({ text }) => {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    try {
      await env.NOTES.put(noteKey(id), JSON.stringify({ id, text, createdAt }));
    } catch {
      return storageError();
    }
    return textResult(`Created note ${id}.`, { id, text, createdAt });
  },
);
```

## Why the good version is called correctly more often

- **Tool naming.** `create_note` is a specific verb-plus-object that matches how users talk ("save a note", "make a note about…"). `manage` is an overloaded verb that describes nothing, so the model cannot tell what it does or when it applies. Clients such as claude.ai load tools on demand by searching names and the start of descriptions for the user's words, so a vague name may never be selected.
- **Tool descriptions.** `create_note` says what it does, when to use it, what it returns, and that it is not idempotent. `manage` has no description, so the model guesses. The description is a prompt: it is the only place we can teach the model when to pick this tool.
- **Input schemas.** `create_note` takes one well-named, required field, `text`. `manage` takes a free-form `action` string plus `z.any()`, so the same tool would have to mean list, read, create and delete at once, and the model must invent the argument shapes. One tool per job keeps each schema small and unambiguous.
- **Validation.** `text` is trimmed and bounded to 1–5000 characters, so empty or oversized calls fail early with a clear message. `z.any()` accepts anything, so bad calls reach the handler and fail later, unpredictably.
- **Structured outputs.** `create_note` returns structured content (`{ id, text, createdAt }`) alongside a short text summary. The model and any UI can both use the structured value. `manage` returns only the string `"ok"`, which carries no data and cannot be parsed reliably.
- **Error handling.** The bad example's try/catch is intentionally illustrative but does not perform a failure-prone operation, so it does not demonstrate an actual storage failure. If a storage operation failed, its catch block would simply re-throw the raw error, giving the model an opaque failure. The good `create_note` tool catches storage failures and returns a stable, recoverable message without exposing internal details.
- **Tool annotations.** `create_note` declares `readOnlyHint: false`, `destructiveHint: false`, `idempotentHint: false`, so the host knows it writes data, does not destroy anything, and creates a new note on each call. `manage` sets none, so the host cannot warn before a write.
- **Destructive operation semantics.** The same reasoning is why Step 02 splits delete into its own `delete_note` tool and marks it `destructiveHint: true`, `readOnlyHint: false`, `idempotentHint: true`, with a description that says it is permanent and irreversible. One overloaded `manage` tool could not tell the host that one branch destroys data and another only reads it, so the host could not put a confirmation in front of the destructive branch without also prompting on every harmless read.

**In one line:** the good tool is shaped around a single user intent, described in the user's words, guarded by a tight schema, and annotated so the host can treat it safely — the bad tool hides four behaviours behind one vague name, so the model has to guess and the host has to trust.
