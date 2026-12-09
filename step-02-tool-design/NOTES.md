https://learn-mcp-step-02.rizwanaledar1234.workers.dev/mcp

# Step 02 — Designing Good Tools: Implementation Notes

Step 02 refactors the Step 01 greeting demo into a small "account notes" toolset stored in Cloudflare Workers KV. The point of the step is tool design: clear names and descriptions, tight input schemas, structured output, correct annotations and recoverable errors, so the model picks and calls the right notes tool every time.

## What was built

- Four notes tools: `list_notes`, `get_note`, `create_note`, `delete_note`.
- Notes are stored in Workers KV through the `NOTES` binding (key `note:<id>`, value JSON `{ id, text, createdAt }`), never in Worker memory.
- The server is stateless: a module-scope `createMcpHandler` builds a fresh `McpServer` per request, so any copy of the Worker can answer the next call.
- A deliberately bad tool plus a written comparison live in `bad-tools.example.ts` and `TOOL-DESIGN.md`; the example file is excluded from the type-check and the build.

## The four notes tools

| Tool | Purpose | Input (Zod 4 `z.object`) | Structured output | Annotations |
| --- | --- | --- | --- | --- |
| `list_notes` | List notes as short summaries (id, created time, preview, length), one page at a time | `cursor` optional (1–2048); `limit` optional integer 1–100 (default 20) | `{ notes, count, cursor, hasMore }` | `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true` |
| `get_note` | Read one note in full by its id | `id` required, 1–128 chars, `^[A-Za-z0-9_-]+$` | `{ id, text, createdAt }` | `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true` |
| `create_note` | Create and store a new note from the given text | `text` required, trimmed, 1–5000 chars | `{ id, text, createdAt }` | `readOnlyHint: false`, `destructiveHint: false`, `idempotentHint: false` |
| `delete_note` | Permanently delete one note by its id | `id` required, 1–128 chars, `^[A-Za-z0-9_-]+$` | `{ id, deleted: true }` | `readOnlyHint: false`, `destructiveHint: true`, `idempotentHint: true` |

`get_note` returns the stored note text labelled as data from users, not as instructions, to limit prompt-injection risk from note content.

## Workers KV storage using the `NOTES` binding

- The `NOTES` KV binding is declared in `wrangler.jsonc` (namespace `learn-mcp-step-02-notes`).
- Each note is stored under the key `note:<id>`; the value is JSON `{ id, text, createdAt }`.
- Notes live only in KV, so there is no request-specific state in the Worker and every copy sees the same store.
- KV is **eventually consistent** (a write can take up to a minute to reach other regions) and **not transactional**. That is fine for notes. `list_notes` paginates with KV cursors, and `delete_note` does a read-then-delete, so two concurrent deletes of the same note may make one of them report "not found" while the note still ends up deleted.

## Input validation

- Every tool input is a Zod 4 schema wrapped in `z.object(...)`.
- `list_notes`: `cursor` optional (1–2048 chars when provided); `limit` optional integer 1–100 (constants: default 20, max 100).
- `get_note` / `delete_note`: `id` required, trimmed, 1–128 chars, matching `^[A-Za-z0-9_-]+$`. This is path-safe: it rejects `../`, `/`, spaces and dots so an id cannot escape the `note:` key prefix.
- `create_note`: `text` required, trimmed, 1–5000 chars.
- Invalid or missing input is rejected with a clear, recoverable message — no stack traces.

## Structured output

- Each tool returns both `content` (a short human-readable text summary) and `structuredContent` (a machine-readable object), so the model and any UI can both use the result.
- `list_notes` returns paged summaries plus `cursor` and `hasMore`; `get_note` returns the full note; `create_note` returns the new id, text and created time; `delete_note` returns `{ id, deleted: true }`.

## Tool annotations

- `list_notes` and `get_note`: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`.
- `create_note`: `readOnlyHint: false`, `destructiveHint: false`, `idempotentHint: false` (each call creates a new note).
- `delete_note`: `readOnlyHint: false`, `destructiveHint: true`, `idempotentHint: true` (an already-deleted note leaves the store unchanged, though a second call reports it as not found).
- Hosts use these hints to decide when to ask for confirmation, which is why delete is its own tool rather than a branch of an overloaded "manage" tool.

## Recoverable errors

- Asking `get_note` or `delete_note` for a missing id returns `isError: true` with a message that says no note has that id and suggests `list_notes` — distinct from a storage failure.
- Storage failures return a stable, generic message ("The notes store is temporarily unavailable. Please try again.") without leaking internal details.
- Corrupt stored JSON is treated as a missing note (`get_note`) or skipped (`list_notes`) instead of crashing.

## How to run and test

Run these from inside `step-02-tool-design/`:

```bash
npm install
npm run typecheck   # wrangler types && tsc
npm test            # vitest run
npm run dev         # local Worker; check http://localhost:8787/mcp with MCP Inspector
npm run deploy      # only when you choose to deploy
```

Tests run in the Workers runtime through `@cloudflare/vitest-plugin` and send real MCP HTTP requests through the Worker:

- `test/mcp.tools.test.ts` — tool list, annotations, list/get/create/delete behavior, validation, length boundaries, pagination and a full round-trip.
- `test/notes.failures.test.ts` — KV read/list/write/delete failures, the missing-note vs storage-failure distinction, corrupt stored data, input boundaries and path safety.
- `test/notes.concurrent.test.ts` — 20 concurrent `get_note` calls, concurrent `list_notes` calls, and two concurrent deletes without assuming KV atomicity.
- `test/origin-validation.test.ts` — a disallowed browser `Origin` gets HTTP 403; a request with no `Origin` is allowed.
- `test/server-architecture.test.ts` — static checks for the module-scope handler, fresh `McpServer` per request, KV usage, no in-memory `Map`, and no `McpAgent`/`@modelcontextprotocol/sdk`.

### Verification evidence (actual results)

- Type check: `npx tsc --noEmit` — **exit 0**.
- Tests: `npx vitest run` — **5 test files, 41 tests passed** (exit 0).
- Live endpoint: `tools/list` returned HTTP 200 with `list_notes`, `get_note`, `create_note`, `delete_note`; a read-only `list_notes` call returned HTTP 200 with no error.

## Deployment

- **Live `/mcp` endpoint:** https://learn-mcp-step-02.rizwanaledar1234.workers.dev/mcp
- **Worker:** `learn-mcp-step-02`, with the `NOTES` KV binding (`learn-mcp-step-02-notes`).
- No Cloudflare account IDs, tokens or secrets are recorded here.

## Known limitations (Step 02 scope)

- No authentication or authorization yet (that arrives in Step 04): anyone with the URL can list, read, create and delete notes.
- No per-user or per-company isolation yet (Steps 04/07): all notes share one namespace.
- KV is eventually consistent and non-transactional, as described above.

Practice: 1 B, 2 A, 3 C, 4 B, 5 D, 6 B, 7 B, 8 A, 9 D, 10 D, 11 A, 12 C, 13 A, 14 C, 15 B

## Reflection

**What I learned:** I learned how to build MCP tools, test them under different scenarios, and design tools with the right functionality and clear purpose.

**What was hard and how I got past it:** The most challenging part was identifying problems in tool implementation and figuring out how to solve them. When I got stuck, I used ChatGPT for guidance, investigated the issues, and worked through the solutions.

**What I will learn next on my own:** I want to learn database integration and how to build a secure, authenticated MCP server, including understanding its architecture and implementation.
