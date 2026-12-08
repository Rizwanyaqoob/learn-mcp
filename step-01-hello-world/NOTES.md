> **Live `/mcp` endpoint:** https://learn-mcp-step-01.rizwanaledar1234.workers.dev/mcp

# Step 01 — Hello World: Implementation Notes

> **Status:** Implemented, deployed and verified end to end in Claude and ChatGPT, with the required `claude.png` and `chatgpt.png` screenshots now saved in the step folder; only GitHub commit/tag/push and the submission form remain. See **Implementation status and verified checks** below for what is done and **Remaining actions** for what is left. The sections after that are the approved build plan, kept for reference; where they say "confirm during implementation", that confirmation is now done and reflected above.

## Implementation status and verified checks

### Implementation

- `step-01-hello-world/` holds a runnable Cloudflare Worker MCP project (source, config, tests); the bootcamp `README.md` is unchanged.
- `/mcp` is served by a module-scope `createMcpHandler` (`agents/mcp/server`) whose factory builds a fresh `McpServer` (MCP SDK v2, `@modelcontextprotocol/server@2.4.0`) per request and registers both tools. There is no request-specific mutable module state.
- Two tools with Zod 4 `z.object(...)` inputs, clear descriptions, read-only annotations, and text + structured content:
  - `greet` — required `name` (trimmed, 1–100 chars); returns a greeting and `structuredContent { greeting, name }`.
  - `get_time` — optional IANA `timezone` (defaults to `UTC`); returns `structuredContent { iso, timezone, formatted }`. An invalid timezone returns a safe, recoverable tool error (no stack traces).
- **Transport, stack and annotations:** the endpoint is stateless Streamable HTTP at `/mcp`, written in TypeScript on Cloudflare Workers. Each tool returns a short text summary plus `structuredContent` and is annotated read-only (`readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`).
- Pinned versions: `agents@0.35.0`, `@modelcontextprotocol/server@2.4.0` (matches the `agents` peer dependency), `zod@4.6.6`, `typescript@7.0.2`, `wrangler@4.171.1`, `vitest@4.1.12`, `@cloudflare/vitest-plugin@1.10.4`, `@types/node@26.6.11`. No `@modelcontextprotocol/sdk` (v1) is installed.

### Verification evidence (actual results)

- `npm run typecheck` (`wrangler types && tsc`) — **passed** (exit 0); the regenerated `worker-configuration.d.ts` was byte-for-byte unchanged.
- `npm test` (`vitest run`) — **4 test files, 18 tests passed** (exit 0).
- `npm audit` — **0 vulnerabilities** (last verified run).
- **Local** MCP Inspector connected to `http://localhost:8787/mcp` and listed/called both tools — **succeeded**.
- **Remote** MCP Inspector connected to the deployed `/mcp` endpoint and listed/called both tools — **succeeded**.
- Invalid timezone was **rejected** with a safe tool error.
- `get_time` was tested with the **default `UTC`** and with **`Asia/Karachi`** — **succeeded**.
- **Concurrency:** the test sends **20 concurrent `tools/call` requests** to `greet` and checks that each reply carries its own name (no cross-request leakage).
- **Origin validation:** a disallowed browser `Origin` returns HTTP `403`; a missing `Origin` is allowed.
- **Static architecture checks** confirm the module-scope handler plus the per-request `McpServer` factory, and guard against `McpAgent` and `@modelcontextprotocol/sdk`.

## Deployment

- **Live `/mcp` endpoint:** https://learn-mcp-step-01.rizwanaledar1234.workers.dev/mcp
- **Worker:** `learn-mcp-step-01`
- **Deployment version ID:** `ecf46d78-e4aa-4e5f-b1b1-0deaa133c525`
- No Cloudflare account IDs, tokens or credentials are recorded here.

## Claude and ChatGPT integration

- **Claude:** successfully connected to the remote MCP server and called `greet` and `get_time`.
- **ChatGPT:** successfully connected to the remote MCP server, and its tool calls were directly verified successfully.
- Both integrations used the deployed `/mcp` endpoint above.

## Screenshots (evidence files)

Required in this folder and committed before tagging: `claude.png` (Claude calling `greet`) and `chatgpt.png` (ChatGPT calling `greet`). **Status: both are now saved at the step root as files** — `claude.png` (51,853 bytes) and `chatgpt.png` (131,905 bytes), both valid PNG files. (This note does not claim the screenshots were visually inspected.)

## Remaining actions

1. **Git (learner, in GitHub Desktop):** review the diff, commit (suggested message `step-01: complete hello world MCP implementation`), then tag `step-01-done` and **Push origin** including the tag.
2. **Submit:** update the submission form (`../SUBMITTING.md` §8) with the fork URL, the last completed step and the live `/mcp` URL. (Not done yet.)

### Test API note: `SELF` is deprecated but retained for now

The tests send real HTTP requests through the Worker runtime using `SELF` from `cloudflare:test`. The installed `@cloudflare/vitest-plugin` types mark `SELF` `@deprecated` and recommend `import { exports } from "cloudflare:workers"` with `exports.default.fetch()`. `SELF` is kept for now because the existing Cloudflare test setup works and passes. **Optional follow-up:** migrate `test/mcp-test-utils.ts` and `test/origin-validation.test.ts` to `exports.default.fetch()`.

### `compatibility_date` note

`compatibility_date` stays `2026-12-07`. The step was created and implemented on **2026-12-07 in UTC** (file timestamps are 2026-12-08 01:11–04:31 local at UTC+05:00, i.e. 2026-12-07 20:11–23:31 UTC). AGENTS.md sets `compatibility_date` to the UTC creation day; the local date `2026-12-08` would have been a future date in UTC at creation time and is rejected.

---

## 1. Objective and expected deliverables

### Objective
Build and deploy the smallest useful remote MCP server for Stockroom: a public proof that customers can reach a live MCP endpoint from Claude and ChatGPT. The server exposes two small tools over Streamable HTTP at `/mcp`, is deployed to Cloudflare Workers as `learn-mcp-step-01`, and is verified locally (Inspector + automated test) and remotely (Claude + ChatGPT).

### Expected deliverables (by end of Step 01 implementation)
- `step-01-hello-world/` contains a runnable Cloudflare Worker MCP project (source + config + tests), with the bootcamp `README.md` left unchanged.
- MCP endpoint served at `/mcp` using Cloudflare's stateless `createMcpHandler` (from `agents/mcp/server`) and MCP SDK v2 (`@modelcontextprotocol/server`, the version `agents` lists as its peer dependency; never `@modelcontextprotocol/sdk`).
- Two tools:
  - `greet` — required `name: string`; returns a friendly greeting.
  - `get_time` — optional IANA `timezone?: string`; returns current time. If `timezone` is omitted, default to `UTC` and include that default explicitly in structured output (README requires optional IANA timezone but does not specify a default).
- Local verification: `wrangler dev` + MCP Inspector (`tools/list`, `tools/call` for both tools).
- Automated tests: Vitest + `@cloudflare/vitest-plugin` proving (a) 20 concurrent real MCP `tools/call` requests to `greet` with different names each return their own name (runtime isolation evidence), and (b) the source architecture creates a fresh `McpServer` per request (structural evidence). The concurrency test alone does not prove the architecture is safe; both checks are required.
- Deployed Worker named `learn-mcp-step-01` on learner's own Cloudflare account; live `https://...workers.dev/mcp` URL works.
- Connected and tested in Claude (claude.ai or Claude Desktop) and ChatGPT (custom MCP server / Plugins flow).
- Evidence in `step-01-hello-world/`: `claude.png`, `chatgpt.png` (cropped, no private data), and `NOTES.md` updated with live `/mcp` URL at top + reflection (learned / hard+how past / learn next on own) at end.
- No secrets or environment variables are required for Step 01; no `.dev.vars` or secret files committed.
- Learner commits/tags (`step-01-done`) and pushes in GitHub Desktop (agent never does this).

## 2. Proposed file structure

```text
step-01-hello-world/
├── README.md                      # bootcamp-owned; DO NOT MODIFY
├── NOTES.md                       # learner notes/plan/reflection; starts with live /mcp URL when deployed
├── package.json                   # scripts: dev, test, deploy, typecheck; pinned deps
├── package-lock.json              # locked install state
├── tsconfig.json                  # strict TS7 type-check only (noEmit), bundler resolution
├── wrangler.jsonc                 # Worker name learn-mcp-step-01, compatibility_date (UTC), no nodejs_compat
├── worker-configuration.d.ts      # generated/maintained by `wrangler types` (not hand-edited)
├── vitest.config.ts               # Cloudflare Vitest plugin config (Workers runtime)
├── src/
│   └── index.ts                   # module-scope createMcpHandler + per-request McpServer factory; exports fetch handler
└── test/
    ├── mcp.tools.test.ts           # tools/list + greet/get_time behavior via real MCP HTTP requests
    ├── greet.concurrent.test.ts    # 20 concurrent real MCP tools/call requests for greet via Worker harness
    ├── origin-validation.test.ts   # invalid Origin -> HTTP 403; missing Origin allowed
    └── server-architecture.test.ts # static/source check: fresh McpServer created per request (factory pattern)
```

Notes:
- No `.dev.vars.example` is planned because Step 01 requires no environment variables or secrets.
- No `node_modules/`, `.wrangler/`, `dist/`, `.dev.vars` committed (covered by root `.gitignore`; still verify).
- Keep layout minimal; no extra abstractions unless needed for clarity.
- If Wrangler template/tooling generates `worker-configuration.d.ts` at a different path, keep tsconfig `types` aligned with the actual generated path.

## 3. Exact dependencies and versions required by the Step 01 README

### Version/identity constraints stated by Step 01 README + AGENTS.md (authoritative)
| Package | Required version / constraint | Why / source |
|---|---|---|
| `@modelcontextprotocol/server` | **MCP SDK v2** package; **exact version must match the `agents` release's peer dependency**. Never `@modelcontextprotocol/sdk` (v1). | Step 01 README prompt 1; AGENTS.md stack |
| `agents` | Version compatible with Cloudflare `createMcpHandler` (`agents/mcp/server`) and whose peer dep selects the SDK v2 `@modelcontextprotocol/server` version above. Pin exact resolved version in `package.json`. | Step 01 prompt 1; AGENTS.md |
| `zod` | **Zod 4** (pin a Zod 4.x release). Every tool input/output/structured result schema uses Zod 4 and is wrapped in `z.object(...)`. | AGENTS.md; README key concepts |
| `typescript` | **Pin TypeScript 7** (7.x). Used only for type-checking (`noEmit`); Wrangler bundles code. | Step 01 prompt 2; AGENTS.md |
| `@types/node` | Installed and listed in tsconfig `types` (with `./worker-configuration.d.ts`). Version compatible with pinned TS 7 / bundler resolution. | Step 01 prompt 2; AGENTS.md |
| `wrangler` | Current Wrangler 4.x compatible with Workers config used; pin exact resolved version. Provides `wrangler dev/deploy/types`. | Step 01 README/AGENTS |
| `vitest` | Pin exact version compatible with `@cloudflare/vitest-plugin`. | Step 01 prompt 5; AGENTS.md |
| `@cloudflare/vitest-plugin` | **Use this package** (not deprecated `@cloudflare/vitest-pool-workers`). Pin exact resolved version. | Step 01 prompt 5; AGENTS.md |
| `@cloudflare/workers-types` (only if needed) | Prefer `wrangler types`-generated `worker-configuration.d.ts`; avoid redundant type packages unless required. | Step 01 prompt 2 (`wrangler types && tsc`) |

### Installed/approved exact versions (scaffold state; no new install/update in this phase)
- `agents@0.35.0` (peer includes `@modelcontextprotocol/server@2.4.0` and `zod@^4.0.0`).
- `@modelcontextprotocol/server@2.4.0`.
- `zod@4.6.6`.
- `typescript@7.0.2`.
- `@types/node@26.6.11`.
- `wrangler@4.171.1`.
- `vitest@4.1.12`.
- `@cloudflare/vitest-plugin@1.10.4`.

### Runtime/config versions
- `compatibility_date`: set to the **UTC** date the step is created (`2026-12-07` in current scaffold; re-check on implementation day before finalizing). No `nodejs_compat` flag.
- `name` in Wrangler config: `learn-mcp-step-01`.

## 4. Architecture of the Cloudflare MCP server

### Runtime shape
- **Transport:** remote MCP over Streamable HTTP at `/mcp` (stateless).
- **Host platform:** Cloudflare Worker (module worker entrypoint exporting `fetch`).
- **Handler:** `createMcpHandler(...)` from `agents/mcp/server`, created **once at module scope**.
- **Per-request server:** the handler receives a factory that runs for every request and:
  1. creates a fresh `McpServer` (SDK v2),
  2. registers `greet` and `get_time` tools with Zod 4 schemas/annotations/handlers,
  3. returns that server for the single request.

### Why this shape
- MCP 2026-07-28 removed protocol sessions / `Mcp-Session-Id` session negotiation for this stateless model; there is no persistent MCP session state to keep between requests. Initialize-handshake behavior must follow the installed MCP SDK and supported protocol version, based on actual verification (do not assume it away).
- Module-scope handler is safe because it holds no request data.
- Fresh per-request `McpServer` prevents cross-request state leakage (critical for runtime concurrency evidence). Structural source inspection is also required because a passing concurrency test alone does not prove the architecture is safe.
- Any durable state would go to KV/D1/Neon/DO (not needed in Step 01). No in-memory request/user data.

### Request flow
```text
Client (Inspector / Claude / ChatGPT)
  -> HTTPS POST/GET (Streamable HTTP) /mcp
    -> Cloudflare Worker fetch
      -> module-scope createMcpHandler (stateless)
        -> route/Host/Origin validation (wrapper) + CORS handling
        -> SDK stateless MCP transport/dispatch (SDK v2)
        -> factory() creates new McpServer
          -> registers greet + get_time
          -> handles this request only (tools/list or tools/call)
      <- MCP response (structured content + concise text)
  <- client displays tool result
```

### Tool design
| Tool | Purpose | Input (Zod 4, wrapped in `z.object`) | Output | Annotations (planned) |
|---|---|---|---|---|
| `greet` | Friendly greeting; proves basic tool call | `name`: required `z.string().trim().min(1).max(100).describe(...)` (tight, descriptive) | structured `{ greeting: string, name: string }` + concise text summary | `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true` (confirm exact field names against installed SDK type during implementation) |
| `get_time` | Current time; gives model a real choice between tools | `timezone`: optional IANA string (`z.string().trim().min(1).max(100).describe(...).optional()`), validated; invalid timezone returns clear recoverable error | structured `{ iso: string, timezone: string, formatted: string }` + concise text summary; `timezone` is the resolved timezone actually used (`UTC` when omitted) | `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true` (confirm exact field names against installed SDK type during implementation) |

Implementation details to confirm during coding (not guessed now):
- Exact SDK v2 `McpServer`/tool registration API signatures for `@modelcontextprotocol/server` + `agents` handler (inspected: `registerTool(name, config, cb)` exists; config includes `inputSchema` as StandardSchemaWithJSON).
- Exact factory signature/return type (`McpServerFactory` from `@modelcontextprotocol/server` returns `McpServer|Server|Promise`).
- **Output contract (must confirm from installed SDK v2 declarations at implementation time):** `ToolCallback` returns `CallToolResult | InputRequiredResult | Promise<...>` (seen in installed `mcp-BCJHyo7l.d.mts`). The planned result shape is `{ content: [{ type: "text", text: string }], structuredContent: <plain object> }`; for tool errors use the SDK-expected error shape (`isError: true` where applicable) with clear text. Do not guess field names beyond what installed types accept; verify `CallToolResult` fields from `node_modules/@modelcontextprotocol/server/dist/types-*.d.mts` before coding.
- **Validation behavior (must confirm after SDK type/runtime check):** distinguish schema/input validation failures (invalid/missing/wrong-type args rejected by Zod/schema validation path) from tool execution errors (e.g., invalid IANA timezone detected during handler execution). Expected client-visible behavior: both return clear, recoverable errors; no opaque stack traces. Implementation should map execution validation failures to an explicit MCP tool error result (`isError: true` + actionable message) and rely on SDK schema validation for malformed inputs unless tests show a clearer explicit check is needed.

### Statelessness rules (hard requirements)
- No mutable module-scope variables holding request data, tool inputs, user identity, or per-call results.
- No global "current request" state.
- `McpServer` and tool registrations created inside per-request factory.
- Handler instance created once at module scope is acceptable only because it holds no request-specific data.
- **Statelessness means:** no persistent MCP session and no request-specific state between requests. No `Mcp-Session-Id` session negotiation/persistence in modern MCP 2026-07-28 Streamable HTTP behavior (sessions and `Mcp-Session-Id` were removed by 2026-07-28). Do not add deprecated session-based behavior.
- **Modern protocol behavior (2026-07-28):** no `initialize` / `notifications/initialized` handshake. Modern requests carry protocol metadata in JSON-RPC `_meta` (see Section 5). Do not introduce an initialize handshake into modern-protocol tests.
- **Legacy compatibility (separate, only if supported):** if the installed SDK/handler still accepts legacy pre-2026-07-28 initialize/session flows, document that as compatibility behavior observed during implementation; do not treat it as the primary/modern Step 01 test path.

## 5. MCP protocol testing & compatibility (evidence-based)

### Verified from official MCP spec (read-only)
- MCP 2026-07-28 changelog: removes protocol-level sessions and `Mcp-Session-Id` from Streamable HTTP; removes `initialize` / `notifications/initialized`; every request carries protocol version and client capabilities in `_meta` (`io.modelcontextprotocol/protocolVersion`, `io.modelcontextprotocol/clientCapabilities`); clients SHOULD identify themselves on each request (`io.modelcontextprotocol/clientInfo`), servers SHOULD identify themselves in each result `_meta` (`io.modelcontextprotocol/serverInfo`); `server/discover` added (MAY be called before other requests); removed SSE resumability/`Last-Event-ID`.
- MCP 2026-07-28 Streamable HTTP transport: modern requests include per-request metadata; Streamable HTTP mirrors selected request metadata into HTTP headers (MCP-Method/Mcp-Name/MCP-Protocol-Version are shown by spec/SDK surfaces) so intermediaries can inspect without parsing body. The JSON-RPC body remains the source of truth; binding mismatch handling must follow actual spec/SDK behavior (not guessed here).

### Verified from installed packages (read-only)
- `agents@0.35.0` `createMcpHandler` wrapper (`dist/handler-stateless-*.js`): enforces route match; enforces Host validation (defaults to localhost/`*.workers.dev` host for workers.dev endpoint when not overridden); enforces Origin validation unless `allowedOriginHostnames: "*"` (default allowlist includes localhost origins and workers.dev hostname / configured cors origin hostname); handles CORS preflight `OPTIONS`; rejects non-POST with JSON-RPC error response status `405`; delegates MCP handling to SDK v2 stateless handler; wraps CORS headers on responses.
- Wrapper CORS default headers include `Content-Type, Accept, Authorization, mcp-session-id, MCP-Protocol-Version, Mcp-Method, Mcp-Name` and methods `GET, POST, DELETE, OPTIONS`. **Interpretation (evidence-limited):** CORS advertisement is not proof of required/accepted MCP runtime behavior. Presence of `mcp-session-id` in CORS headers is compatibility/advertisement evidence only; do not use `Mcp-Session-Id` in modern 2026-07-28 tests.
- Installed SDK v2 declarations (`@modelcontextprotocol/server` types) expose MCP-Protocol-Version handling and `_meta` key constants (`CLIENT_CAPABILITIES_META_KEY`, `CLIENT_INFO_META_KEY`, `PROTOCOL_VERSION_META_KEY`/server info related symbols exist in package surface). Exact runtime enforcement, required header names, and rejection behavior below the wrapper are **not fully verified from minified source**.

### Modern 2026-07-28 protocol test requirements (must verify before/while writing tests)
- Tests MUST send real MCP Streamable HTTP JSON-RPC requests through the actual Cloudflare Worker runtime (`exports.default.fetch()` / selected Worker harness path), not direct tool-handler calls.
- Do **not** include an `initialize` handshake or `notifications/initialized` in the modern 2026-07-28 test flow. Do **not** send/expect `Mcp-Session-Id`.
- For each modern JSON-RPC request (`tools/list`, `tools/call`), include and verify the required modern metadata in request JSON-RPC `_meta` (per 2026-07-28 spec): `io.modelcontextprotocol/protocolVersion` = `"2026-07-28"` and `io.modelcontextprotocol/clientCapabilities` (object). SHOULD include `io.modelcontextprotocol/clientInfo` (name/version) per spec; include it in tests unless installed SDK behavior proves otherwise.
- For Streamable HTTP requests, include/verify modern headers used by the binding (confirm against spec + installed SDK/runtime): `Content-Type: application/json`; `Accept` including `application/json` and `text/event-stream` as required by Streamable HTTP/SSE-capable handler; `MCP-Protocol-Version: 2026-07-28`; `Mcp-Method` matching the JSON-RPC method (e.g. `tools/list`, `tools/call`); `Mcp-Name` for `tools/call` (tool name). If installed SDK/runtime requires different casing/values, follow actual verified behavior and record evidence in NOTES.
- Also verify server/result metadata expectations only where actually returned by installed SDK/handler: 2026-07-28 says servers SHOULD identify themselves in each result `_meta` (`io.modelcontextprotocol/serverInfo`); assert only after observing actual behavior.
- `server/discover` is MAY before other requests. Do not require it unless the installed SDK/handler requires it; if used, keep it as a separate compatibility/discovery check.

### Legacy compatibility (separate)
- Only test legacy initialize/session behavior if the installed SDK/handler supports it and it is needed for client compatibility evidence. Label it clearly as legacy/pre-2026-07-28 compatibility, separate from the modern 2026-07-28 pass criteria.

### Evidence rule
- If a header/metadata field is required by spec but runtime behavior differs in installed SDK/agents, record the exact observed request/response evidence in NOTES and adjust tests to match verified modern behavior without weakening security/validation.

## 6. Implementation sequence

1. **Pre-flight (read-only):** confirm working dir is repo root; confirm `step-01-hello-world/README.md` unchanged; confirm UTC date for `compatibility_date` (re-check before finalizing).
2. **Scaffold files (already present):** package/tsconfig/wrangler/src placeholder exist. Do not touch `package.json`/`package-lock.json`.
3. **TypeScript config adjustment (needed):** add `"test/**/*.ts"` to `tsconfig.json` `include` so `npm run typecheck` (`wrangler types && tsc`) covers tests. Keep strict/noEmit/bundler/isolatedModules/types unchanged.
4. **Implement server (Stage 1):** module-scope `createMcpHandler` with per-request factory building fresh `McpServer`; register `greet` and `get_time` with clear descriptions, Zod 4 `z.object(...)` schemas, annotations, structured output + concise text, recoverable validation/timezone errors.
5. **Typecheck:** `npm run typecheck` (`wrangler types && tsc`) — fix until clean.
6. **Add tests (Stage 2):** add `vitest.config.ts` and test files using the selected Worker test API; include real MCP protocol tests, 20-call concurrency test, Origin 403 test, missing-Origin-allowed test, and source-architecture inspection.
7. **Run tests:** `npm test` — fix until passing. Do not mark passing without actual command evidence.
8. **Local manual verification:** `npm run dev` (`wrangler dev`), MCP Inspector against local `/mcp`, `tools/list`, call both tools with valid/invalid inputs.
9. **Deploy (only when explicitly asked):** `wrangler login` (user action) then `npm run deploy` / `wrangler deploy`; record resulting `workers.dev` `/mcp` URL.
10. **Remote verification:** connect same deployed URL in Claude and ChatGPT; run a prompt that calls `greet`; capture cropped screenshots as `claude.png` and `chatgpt.png`.
11. **Notes/evidence:** update `NOTES.md` (live URL at top, how to run/test/deploy, reflection three lines). Do not touch README.
12. **Handoff for learner review:** show diff/status; learner reviews in GitHub Desktop, commits, tags `step-01-done`, pushes, submits form. Agent does none of these.

## 7. Local testing and MCP Inspector verification

### Commands (from inside `step-01-hello-world/`)
- Install (only when approved): `npm install` (already completed earlier; do not repeat unless needed)
- Typecheck: `npm run typecheck` (must run `wrangler types && tsc`)
- Dev server: `npm run dev` (Wrangler local dev)
- Test: `npm test`

### MCP Inspector checks (before deploy)
1. Start local Worker (`npm run dev`) and note local URL (typically `http://localhost:8787/mcp`).
2. Open MCP Inspector against the local `/mcp` endpoint (Streamable HTTP transport).
3. Confirm `tools/list` shows exactly the expected tools: `greet`, `get_time` with clear descriptions and input schemas.
4. Call `greet` with `{ "name": "Quratulain" }` (and a few other names) — response includes that name.
5. Call `get_time` with no args — returns current time with resolved timezone `UTC` (default) explicitly in structured output.
6. Call `get_time` with `{ "timezone": "Asia/Karachi" }` (valid IANA) — returns time for that timezone and includes that timezone in structured output.
7. Call `get_time` with invalid timezone — returns clear, recoverable error (not opaque crash).
8. Confirm stateless behavior in practice (no persistent MCP session / no request-specific state between requests). Record actual modern 2026-07-28 request headers/`_meta` required by the installed SDK/handler and any separately observed legacy compatibility behavior.

### Pass criteria
- Inspector lists both tools.
- Both tools return structured content plus a concise text summary.
- Invalid input produces a clear error.
- Local behavior matches what will be deployed (same `/mcp` path).

## 8. Vitest test strategy, including 20 concurrent tool calls

### Test stack / selected Worker test API
- Use `@cloudflare/vitest-plugin` with Vitest (installed: plugin `1.10.4`, vitest `4.1.12`).
- `vitest.config.ts` uses `defineConfig` from `vitest/config` and `cloudflareTest` (or `cloudflare` export name as provided by installed package; confirm exact export in installed `dist/pool/index.d.mts` during implementation — `cloudflareTest` is present) with `wrangler: { configPath: "./wrangler.jsonc" }`.
- **Selected runtime test API:** prefer `import { exports } from "cloudflare:workers"` and call `exports.default.fetch(request, env?, ctx?)` / Worker entry fetch for real HTTP integration through the Worker runtime (non-deprecated; supported by current plugin/runtime docs pattern). If that shape is not convenient in this project, fallback to `import { SELF } from "cloudflare:test"` is available but **deprecated** per installed `cloudflare:test` types (`SELF` marked deprecated; recommends `exports.default.fetch()`); do not use deprecated API without a specific reason documented in NOTES.
- Do not use `@cloudflare/vitest-pool-workers` (deprecated).
- The plugin runs tests in the Workers runtime via Miniflare/workerd; tests should avoid Node-only APIs except where explicitly supported (source-reading test may use Node fs if Vitest environment allows it; if not, use a static string snapshot/import-safe approach and document limitation).

### Core concurrency test (`greet`) — real MCP protocol requests
- Use **actual MCP Streamable HTTP protocol requests** sent through the Worker runtime test harness to `/mcp` (real HTTP requests handled by the Worker).
- Send real MCP JSON-RPC messages for `tools/call` (and any required protocol envelope/headers discovered during implementation). Do not call tool handler functions directly.
- Build 20 distinct names (e.g. `user-01` .. `user-20`).
- Send 20 concurrent MCP `tools/call` requests for `greet`, one per name, in parallel (`Promise.all`).
- For each response assert:
  - transport/HTTP/MCP request succeeded (no transport/server error),
  - the MCP tool result is well-formed,
  - structured/text result contains the exact corresponding name,
  - response does not contain any other test name in the name-specific field (guards cross-mixing),
  - response count is 20.
- This provides **runtime evidence** that concurrent requests do not cross-mix results. It does **not** by itself prove the architecture is safe. Structural inspection is required separately.

### Separate source-architecture inspection test (required)
- Add a focused test that reads/inspects `src/index.ts` and asserts the required stateless pattern is present:
  - `createMcpHandler` is imported from `agents/mcp/server` and created once at module scope (not inside `fetch` / not per request).
  - a factory function creates a **new `McpServer`** and registers tools inside that factory (fresh per request), not a single module-scope `McpServer` instance reused across requests.
  - no deprecated `McpAgent` usage and no `@modelcontextprotocol/sdk` v1 import.
- This is a structural guardrail, not a runtime proof. It complements the concurrency test.

### Additional focused tests (small, high value)
- `tools/list` (real MCP request through harness) includes `greet` and `get_time` with schemas/descriptions.
- `greet` rejects missing/empty `name` with a clear validation-style error.
- `get_time` returns current time with default/no timezone and structured output includes `timezone: "UTC"`.
- `get_time` accepts a valid IANA timezone (e.g. `Asia/Karachi`) and rejects an invalid one with recoverable error.
- **Origin validation (security):** request with an invalid/disallowed browser `Origin` receives HTTP `403`; request without `Origin` is not rejected solely for missing Origin.

### What would break with module-scope `McpServer` (to document in NOTES.md during implementation)
- A single `McpServer` created once at module scope could retain per-request/mutable registration or transport-related state across requests; under concurrent requests, handlers/closures could observe wrong request context, causing cross-talk (wrong name returned), race conditions, or hard-to-reproduce failures. It also conflicts with the required stateless per-request factory pattern. The concurrency test can expose cross-talk, but only the source-architecture inspection confirms the required factory-per-request structure.

### Determinism notes
- Concurrency test uses unique names as the identity signal, not timing.
- Time test should assert shape/valid ISO or formatted output and timezone field, not an exact second value.

## 9. Cloudflare deployment and remote verification

### Deployment (only when user explicitly asks; user performs auth)
1. Learner runs `wrangler login` (agent does not run auth commands).
2. From `step-01-hello-world/`: `npm run deploy` (or `wrangler deploy`).
3. Confirm Worker name is `learn-mcp-step-01` and deployment URL is on learner's own Cloudflare account.
4. Capture the exact MCP URL: `https://learn-mcp-step-01.<account-subdomain>.workers.dev/mcp`.

### Remote smoke verification
- `curl`/browser not sufficient alone for MCP; use MCP Inspector or client connection against remote `/mcp`.
- Run `tools/list` and call `greet`/`get_time` against the deployed URL.
- Confirm no secrets or environment variables were required/created.

## 10. Claude and ChatGPT connector testing

### Claude (primary)
- Claude web/Desktop: add custom connector using the deployed `/mcp` URL (Customize -> Connectors; menu names may change, verify against current UI/docs).
- One connector per step on Free plan; on paid plan disable old step connectors so only the tested one is active.
- Test prompt: ask Claude to call `greet` for a specific name (and optionally `get_time` for an IANA timezone).
- Save cropped screenshot showing the tool call/result as `claude.png` in `step-01-hello-world/`.

### ChatGPT (must also work)
- Add the deployed `/mcp` URL as a custom MCP server in ChatGPT Plugins (formerly developer mode); follow current OpenAI/Step 01 instructions.
- Run the same `greet` test prompt.
- Save cropped screenshot as `chatgpt.png`.

### Evidence rules
- Screenshots must show the model calling `greet`.
- Crop to remove private account details.
- More evidence files are allowed, but `claude.png` and `chatgpt.png` are required names.

## 11. Security considerations

- **No secrets / no env vars:** Step 01 has no auth and needs no secrets or environment variables. Do not create/use real tokens. No `.dev.vars` / `.dev.vars.example` is planned.
- **Origin validation vs CORS (distinct):** Origin validation is a request-side security check (reject disallowed browser `Origin` with `403`). CORS headers are response-side browser policy headers (`Access-Control-*`) and do not by themselves authenticate or authorize requests. Do not confuse them.
- **MCP Streamable HTTP Origin validation (required):** `createMcpHandler` wrapper in installed `agents@0.35.0` validates Host and Origin by default for localhost/workers.dev endpoints (and can be configured for custom domains with `allowedHostnames`/`allowedOriginHostnames`). For Step 01 default workers.dev deployment, rely on this built-in validation. Do **not** set `allowedOriginHostnames: "*"`. Do not disable built-in validation. Keep default CORS behavior; do not relax it unnecessarily.
- **Explicit validation layer:** not required if installed handler rejects invalid Origins with HTTP 403 as expected. Implementation/tests must confirm. If the installed version does **not** reject invalid Origins with HTTP 403, add an explicit Worker-level validation layer before invoking the handler that rejects malformed/opaque/non-HTTP/disallowed `Origin` values with HTTP `403` and allows valid/absent Origins per the MCP rule.
- **Required security tests:** invalid/disallowed browser `Origin` (e.g. `https://evil.example`) => HTTP `403`; missing `Origin` is not rejected solely for absence.
- **Least privilege:** no Cloudflare bindings/resources beyond what the Worker needs (none expected). No D1/KV/DO/Queues.
- **Input validation:** all tool inputs validated with Zod 4 `z.object(...)`; tight limits (`name` required, trimmed, bounded length; `timezone` optional but validated). Reject bad input with clear errors.
- **No injection surface expansion:** do not execute shell commands or evaluate user input; `get_time` uses date/time APIs only, timezone treated as data.
- **Output safety:** return concise text + structured content; no secrets, stack traces, or internal internals in errors.
- **Statelessness:** no persistent MCP session and no user/request data stored in module scope or memory between requests.
- **Transport/spec hygiene:** Streamable HTTP `/mcp` only. Follow modern MCP 2026-07-28 behavior: no `initialize`/`notifications/initialized` handshake in modern tests and no `Mcp-Session-Id` session negotiation/persistence. Use required modern protocol metadata (`_meta` protocolVersion/clientCapabilities; clientInfo SHOULD) and verify required Streamable HTTP headers with installed SDK/spec. Keep any legacy initialize/session handling separate and only as compatibility evidence if supported. No HTTP+SSE transport.
- **Dependency hygiene:** pin versions, minimal deps, no `@modelcontextprotocol/sdk` v1.
- **Public endpoint awareness:** deployed URL is public; tools are read-only/demo-only and expose no private data. Real auth arrives in Step 04.
- **Agent safety:** agent must not run deploy/auth commands, access secrets, commit/tag/push.

## 12. Completion checklist

### Build / code (completed)
- [x] `step-01-hello-world/` contains project files; `README.md` unchanged.
- [x] `package.json` has `dev`, `test`, `deploy`, `typecheck` scripts.
- [x] `typecheck` script runs `wrangler types && tsc`.
- [x] TS7 pinned; tsconfig strict, `noEmit`, `moduleResolution: "bundler"`, `isolatedModules`, `types` include `./worker-configuration.d.ts` and `node`; `include` covers `test/**/*.ts`.
- [x] `wrangler.jsonc` names Worker `learn-mcp-step-01`, sets UTC `compatibility_date`, no `nodejs_compat`.
- [x] `createMcpHandler` from `agents/mcp/server` used; handler created once at module scope.
- [x] Per-request factory creates fresh `McpServer` and registers tools for every request.
- [x] No request-specific/module-scope mutable state.
- [x] No deprecated `McpAgent`; no `@modelcontextprotocol/sdk` v1.
- [x] `greet` and `get_time` implemented with clear descriptions, Zod 4 `z.object(...)` input schemas, annotations, structured content + concise text summary.
- [x] `get_time` default omitted timezone resolves to `UTC` and structured output includes resolved timezone.
- [x] Clear recoverable errors for invalid inputs (schema validation) and invalid timezone (tool execution validation).
- [x] Invalid browser `Origin` is rejected with HTTP `403` (verified via `createMcpHandler` behavior or explicit validation layer if needed); `allowedOriginHostnames: "*"` is not used.

### Verification
- [x] `npm run typecheck` passes (actual command evidence).
- [x] `npm test` passes (actual command evidence).
- [x] Concurrency test uses real MCP protocol requests through the Worker test harness and proves 20 concurrent `greet` calls return their own names (runtime evidence).
- [x] Source-architecture inspection test confirms fresh `McpServer` creation per request / module-scope handler pattern (structural evidence).
- [x] Origin validation test confirms invalid `Origin` -> HTTP `403` and missing `Origin` is not rejected solely for absence.
- [x] MCP Inspector local `tools/list` and `tools/call` pass for both tools.
- [x] Deployed to own Cloudflare account; remote `/mcp` URL works.
- [x] Claude connector test passes; `claude.png` saved.
- [x] ChatGPT custom MCP server test passes; `chatgpt.png` saved.

### Submission / repo hygiene (learner actions)
- [ ] No secrets committed; no `.dev.vars` or env/secret files committed (Step 01 needs no env vars).
- [x] `NOTES.md` starts with live `/mcp` URL.
- [x] `NOTES.md` ends with reflection (learned / hard+how past / learn next on own).
- [ ] Learner reviews diff, commits, tags `step-01-done`, pushes in GitHub Desktop.
- [ ] Learner submits/updates form.

## 13. OpenCode permissions and restrictions

### Allowed for this planning task
- Read/inspect repo files (`AGENTS.md`, step README, docs, skills, configs).
- Create/update `step-01-hello-world/NOTES.md` (this plan).
- Read-only commands for inspection (e.g., listing files, checking UTC date).
- Read official docs needed to verify plan assumptions (e.g., handler Origin validation).

### Explicitly prohibited (this task / unless learner explicitly asks later)
- Do **not** modify `step-01-hello-world/README.md` or any bootcamp-owned README/AGENTS/SUBMITTING/skill files.
- Do **not** create application source code/config/tests for the server (plan only).
- Do **not** install packages (`npm install`, etc.).
- Do **not** run deployment/auth commands (`wrangler login`, `wrangler deploy`, `wrangler secret put`, Cloudflare/OpenAI/Claude account actions).
- Do **not** commit, tag, or push. Do **not** open PRs to `panaversity/learn-mcp`.
- Do **not** access, read, create, or exfiltrate secrets (`.dev.vars` real values, tokens, API keys, account IDs).
- Do **not** run destructive commands.

### Future implementation guardrails (when user approves coding)
- Work only inside `step-01-hello-world/` except read-only context.
- Use least privilege; no production credentials.
- Before any command that changes system state beyond local files, explain it and get confirmation.
- Never commit/push/tag; learner reviews in GitHub Desktop.
- If a skill reference conflicts with AGENTS/Step README, follow AGENTS/Step README.

## 14. Unresolved questions / risks

1. **`compatibility_date` (UTC) timing:** local date was `2026-12-08` but UTC was `2026-12-07` during scaffold. AGENTS requires `compatibility_date` = day step is created, in UTC; a local date ahead of UTC is rejected. Re-check before final implementation.
2. **Exact numeric dependency versions:** already pinned/installed for scaffold (`agents@0.35.0`, `@modelcontextprotocol/server@2.4.0`, `zod@4.6.6`, TS7, etc.). Do not reinstall/update.
3. **SDK v2 CallToolResult typing details:** installed `mcp-BCJHyo7l.d.mts` confirms `ToolCallback` returns `CallToolResult | InputRequiredResult`, but exact `CallToolResult` field typing was not fully extracted in this pass (bundled type files). Confirm exact shape/`structuredContent`/`isError` fields from installed `types-*.d.mts` before coding.
4. **MCP modern protocol metadata/header behavior:** wrapper enforces POST/Host/Origin/CORS and advertises MCP headers; underlying SDK stateless handler runtime requirements must be verified during implementation/tests. Modern 2026-07-28 tests must not use initialize/session negotiation; they must include required `_meta` protocol metadata and verify required Streamable HTTP headers against actual installed SDK/spec behavior.
5. **Vitest Worker integration API:** selected non-deprecated approach is `exports.default.fetch()` via `cloudflare:workers` (per installed `cloudflare:test` type deprecation note pointing away from `SELF`). Confirm exact import/usage with installed plugin version during test implementation; `SELF` exists but is deprecated.
6. **Origin validation runtime behavior:** wrapper code shows Origin/Host validation; Cloudflare docs also describe this. Confirm 403 behavior with the actual installed version in tests; add explicit Worker-level check only if missing.
7. **ChatGPT MCP connection UI wording:** README notes "ChatGPT Plugins (formerly called developer mode)"; UI names may change. Verify against current OpenAI docs during testing.
8. **No existing code pattern in repo:** Step 01 establishes the pattern. Extra care needed to match AGENTS/README exactly.

## Reflection

**What I learned:** I learned how to build an MCP server and understand its architecture. I also learned how to connect an MCP server with Claude and ChatGPT, inspect and test MCP tools using MCP Inspector, and deploy the server on Cloudflare Workers. I gained a better understanding of MCP architecture, security, and efficient development practices.

**What was challenging and how I overcame it:** Understanding the MCP architecture and resolving implementation issues was challenging. Whenever I encountered a problem, I used ChatGPT to investigate it, understand the underlying issue, and work toward a solution. This process challenged my existing skills and helped me learn through practical problem-solving.

**What I will learn next:** I am looking forward to the next task and new technical challenges. I want to take on more difficult problems, strengthen my engineering skills, and push myself beyond my current comfort zone.
