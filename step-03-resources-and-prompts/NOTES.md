Live MCP URL: https://learn-mcp-step-03.rizwanaledar1234.workers.dev/mcp

# Step 03 — Resources and Prompts: Notes

## What I built

Step 03 extends the Step 02 notes server with MCP resources and one MCP prompt, while keeping the existing notes tools and Workers KV storage.

- Tools: `list_notes`, `get_note`, `create_note`, `delete_note`.
- Resource template: `note://{id}`, with `resources/list` and `resources/read`.
- Prompt: `summarize_notes`, with an optional `tag` focus hint.
- Notifications: `notifications/resources/list_changed` after a successful note creation or deletion.
- Notes are stored in Workers KV through the `NOTES` binding, never in Worker memory. The server is stateless: a module-scope `createMcpHandler` builds a fresh `McpServer` for each request.

## The three MCP primitives

- **Tool:** Executes an action on behalf of the user.
- **Resource:** Provides read-only data/context to the AI application.
- **Prompt:** Provides reusable, predefined instructions for a task.

## Why MCP prompts are less commonly used and how skills differ

MCP prompts are less commonly used because their discovery and activation depend on the AI client. Different clients provide different ways to discover and invoke prompts, and users may need to select them manually. In this step, both Claude and ChatGPT could use the tools and attempt resource reads, but neither client exposed the `summarize_notes` prompt in its connector interface. The prompt was therefore verified with the MCP Inspector.

Skills provide reusable instructions and supporting knowledge that can be customized for specific tasks. Compatible AI clients can load and use skills through their supported mechanisms, which makes them useful across different AI applications. A summarization skill could be loaded by an agent when relevant, while an MCP prompt must be discovered and invoked by the client or user.

## Feature classification (technical review of the server as built)

| Feature | Primitive | Why |
| --- | --- | --- |
| `list_notes` | Tool | The model decides when it needs the notes list, and the tool can filter and paginate the result. |
| `get_note` | Tool | The model decides when it needs one note. It duplicates `resources/read`, but it is the portable fallback for clients that do not expose resources directly. |
| `create_note` | Tool | It changes state, so the model calls it as an action rather than reading data. |
| `delete_note` | Tool | It destroys state; it needs an action, a clear error when the note is missing, and (from Step 16) confirmation. |
| `note://{id}` with `resources/list` and `resources/read` | Resource | It is read-only data at a stable URI, and the host app or user chooses whether to attach it. The model does not read it by default. |
| `summarize_notes` | Prompt | It is a user-controlled message template with an optional `tag`; `prompts/get` returns instructions, not a finished summary. |
| resource list-changed notice | Protocol notification | It is not a fourth primitive; it tells clients with an open `subscriptions/listen` stream that the resource list changed. |

**Suggested moves:** no code change now. `get_note` could be retired in favour of `resources/read`, but keeping it gives every client a working path to the same data. `summarize_notes` stays as this step's prompt example; a reusable procedure would be shipped as a skill over MCP in Step 10.

## Resource notifications: why they work this way

The handler is stateless and the notice is not a durable broadcast. A notification reaches only a client that already has an open `subscriptions/listen` stream on the same handler instance, which is enough here because resources are a convenience and a client can always call `resources/list` again. The live list can also lag by up to about a minute because Workers KV caches list results. Durable, cross-instance events arrive with Durable Objects, Queues and Workflows in later steps.

The repo's real-HTTP verifier is `scripts/verify-resource-notifications.mjs`, run by `npm test`. It verifies three cases: create note -> list_changed, delete existing note -> list_changed, and delete missing note -> no list_changed.

## How to run and test

Run these commands from inside `step-03-resources-and-prompts/`:

```bash
npm install
npm run typecheck   # wrangler types && tsc
npm test            # vitest run + real-HTTP resource notification verifier
npm run dev         # local Worker at http://localhost:8787/mcp
npm run deploy      # deploy learn-mcp-step-03
```

Test files cover the four notes tools, validation and failure cases, concurrency, origin validation, resources, prompts, and server architecture. The notification verifier starts a local Wrangler server and checks the real SSE notification flow.

## Verification evidence

Verified on 22 December 2026:

- `npx tsc --noEmit`: exit 0.
- Vitest: 7 test files, 60 tests passed.
- Resource notification verifier: 3/3 scenarios passed.
- Live endpoint `https://learn-mcp-step-03.rizwanaledar1234.workers.dev/mcp` returned HTTP 200 for `tools/list` and `prompts/list`.
- No secrets are committed; `.dev.vars` and local Cloudflare state are ignored.

## Client testing and screenshots

### Claude

- `claude_tool_step3.png` (also saved as the required `claude.png`) shows Claude using the Stockroom Step 03 connector: creating a note, listing notes, and reading the note by ID.
- `claude_resources_step3.png` shows Claude loading the resource URI `note://<id>` and returning the exact note text. Claude reported that it fetched the content through a tool call (`read_resource_link`) rather than direct resource attachment, because the connector UI did not expose the resource as a native attachment.
- Claude did not expose the `summarize_notes` prompt in the connector interface, so the prompt could not be run there. This is a client support limitation, not a server failure.

### ChatGPT

- `chatgpt_tool_step3.png` (also saved as the required `chatgpt.png`) shows ChatGPT using the Stockroom Step 03 connector to list and read notes and confirm the created note appears.
- `chatgpt_resources_step3.png` shows ChatGPT requesting the `note://<id>` resource and returning the exact text, while noting that its connector currently exposes `get_note` but not a dedicated `read_resource` tool. The content was verified through `get_note`.
- `chatgpt_prompt_step3.png` shows ChatGPT reporting that `summarize_notes` is not exposed in the connector interface and that it cannot execute the prompt. This records ChatGPT's current prompt limitation honestly.

### MCP Inspector

- `mcp_inspector_resources_test.png` shows the Inspector connected to `learn-mcp-step-03`, the `note://{id}` resource template, a successful resource read returning the note text, and the `RESOURCES/READ` exchange in the Protocol panel.
- `mcp_inspector_prompt_test.png` shows the Inspector Prompts tab with `summarize_notes` selected and the generated prompt messages, including the `tag = deployment` focus hint and the `PROMPTS/GET` exchange. This is the documented fallback for clients that do not show prompts.

Screenshots were cropped to remove private information, and the local Inspector token is not included in the committed images.

## Deployment evidence

- Live MCP URL: https://learn-mcp-step-03.rizwanaledar1234.workers.dev/mcp
- Worker: `learn-mcp-step-03`
- Deployment version: `8c50c9fd-ce46-4971-ab92-de3e71cb7404`
- Production KV binding: `NOTES`
- Production KV namespace: `fd5a206cbc9d4e2481feb617270100ee`

**Cloudflare KV eventual consistency:** an immediate `resources/list` after `create_note` can return a stale list while `resources/read` for the new ID succeeds. This is expected KV list-cache propagation lag (up to about 60 seconds), not a deployment failure.

## Known limitations (Step 03 scope)

- No authentication or authorization yet (Step 04).
- No per-user or per-company isolation yet (Steps 04 and 07); all notes share one namespace.
- KV is eventually consistent and non-transactional.
- Claude and ChatGPT currently do not expose MCP prompts in their connector interfaces; `summarize_notes` was verified with the MCP Inspector.
- Claude and ChatGPT did not provide native resource attachment in this test; both returned the note content through tool calls, and the Inspector verified `resources/read` directly.

## Status checklist

- [x] Existing Step 02 tools carried forward and available in Step 03 (`list_notes`, `get_note`, `create_note`, `delete_note`).
- [x] `note://{id}` resource template registered.
- [x] Resource listing and reading implemented.
- [x] Resource list-changed notifications after successful note creation and deletion, and no notification when deleting a missing note.
- [x] `summarize_notes` prompt registered with an optional `tag`.
- [x] Prompt argument validation and error cases tested.
- [x] Typecheck passes (`npm run typecheck` exit 0).
- [x] Vitest tests pass (7 files, 60 tests).
- [x] Real-HTTP resource notification verifier passes (3/3 scenarios).
- [x] `NOTES.md` starts with the live `/mcp` URL.
- [x] Step 03 deployed and the live `/mcp` URL verified.
- [x] Step 03 code committed and pushed to `origin` (`4443521`); this NOTES and screenshot update still needs committing.
- [x] No secrets committed.
- [x] Claude client testing completed: tools and resource URI tested; prompt limitation recorded. Evidence: `claude.png`, `claude_tool_step3.png`, `claude_resources_step3.png`.
- [x] ChatGPT client testing completed: tools and resource URI tested; prompt limitation recorded. Evidence: `chatgpt.png`, `chatgpt_tool_step3.png`, `chatgpt_resources_step3.png`, `chatgpt_prompt_step3.png`.
- [x] MCP Inspector verification completed: resource read and `summarize_notes` prompt run captured. Evidence: `mcp_inspector_resources_test.png`, `mcp_inspector_prompt_test.png`.
- [x] Screenshots saved in this step folder with the required `claude.png` and `chatgpt.png` names plus clear additional evidence files.
- [x] Reflection written in my own words below.
- [ ] Fork synced with the bootcamp repo (currently 2 commits behind `upstream/main`; sync before Step 04).
- [ ] Final changes committed, `step-03-done` tag created and pushed in GitHub Desktop.
- [ ] Submission form updated with Step 3 and the live URL.

## Reflection

- **What I learned:** I learned how to build, test and deploy MCP prompts and resources, and how tools, resources and prompts fit together in a remote MCP server.
- **What was hard and how I got past it:** Fixing errors in the prompt implementation and getting it tested was hard. I built and tested it several times and checked it through ChatGPT and the MCP Inspector until the implementation and tests passed. I also learned that Claude and ChatGPT currently do not expose prompts, so the Inspector was needed to verify `summarize_notes`.
- **What I will learn next on my own:** Authentication and authorization: how to build a secure, authenticated MCP server and understand its architecture.
