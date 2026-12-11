Live MCP URL: https://learn-mcp-step-03.rizwanaledar1234.workers.dev/mcp

# Step 03 — Resources and Prompts: Notes

## What I'm building

A remote MCP notes server that extends Step 02 with MCP Resources and a `summarize_notes` Prompt, while preserving the existing note tools and KV storage.

## The three MCP primitives

- **Tool:** Executes an action on behalf of the user.
- **Resource:** Provides read-only data/context to the AI application.
- **Prompt:** Provides reusable, predefined instructions for a task.

## Why MCP Prompts Are Less Commonly Used and How Skills Differ

MCP Prompts are less commonly used because their discovery and activation depend on the AI client. Different clients may provide different ways to discover and invoke prompts, and users may need to select them manually.

Skills provide reusable instructions and supporting knowledge that can be customized for specific tasks. Compatible AI clients can load and use Skills through their supported mechanisms, making them useful across different AI applications.

For example, the `summarize_notes` MCP Prompt provides predefined instructions for summarizing notes, but it must be discovered and invoked by the client or user. A summarization Skill can provide reusable instructions that an AI agent loads when they are relevant to its task.

## Feature classification (technical review of the server as built)

The Step 03 README asks for each feature to be matched to a primitive, with a reason, and for anything that should move to be named. This is a technical review of the implemented server; confirm or edit it in your own words.

| Feature | Primitive | Why |
| --- | --- | --- |
| `list_notes` | Tool | The model decides when it needs the notes list, and the tool can filter and paginate the result. |
| `get_note` | Tool | The model decides when it needs one note. It duplicates `resources/read`, but it is the portable fallback for clients that do not expose resources. |
| `create_note` | Tool | It changes state, so the model calls it as an action rather than reading data. |
| `delete_note` | Tool | It destroys state; it needs an action, a clear error when the note is missing, and (from Step 16) confirmation. |
| `note://{id}` with `resources/list` and `resources/read` | Resource | It is read-only data at a stable URI, and the host app or user chooses whether to attach it. The model does not read it by default. |
| `summarize_notes` | Prompt | It is a user-controlled message template with an optional `tag`; `prompts/get` returns instructions, not a finished summary. |
| resource list-changed notice | Protocol notification | It is not a fourth primitive; it tells clients with an open `subscriptions/listen` stream that the resource list changed. |

**Suggested moves:** no code change now. `get_note` could be retired in favour of `resources/read`, but keeping it gives every client a working path to the same data. `summarize_notes` stays as this step's prompt example; a reusable procedure would be shipped as a skill over MCP in Step 10.

## Resource notifications: why they work this way

The handler is stateless and the notice is not a durable broadcast. A notification reaches only a client that already has an open `subscriptions/listen` stream on the same handler instance, which is enough here because resources are a convenience and a client can always call `resources/list` again. The live list can also lag by up to about a minute because Workers KV caches list results. Durable, cross-instance events arrive with Durable Objects, Queues and Workflows in later steps.

The repo's real-HTTP verifier is `scripts/verify-resource-notifications.mjs`, run by `npm test`; it is what produced the 3/3 evidence below. The manual equivalent against `npm run dev` (default port 8787) is two terminals:

```powershell
# Terminal 1: hold the stream open (it prints the acknowledgement and later the notification)
curl.exe -N -X POST http://127.0.0.1:8787/mcp -H "accept: application/json, text/event-stream" -H "content-type: application/json" -H "mcp-protocol-version: 2026-07-28" -H "mcp-method: subscriptions/listen" -d '{"jsonrpc":"2.0","id":900,"method":"subscriptions/listen","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{},"io.modelcontextprotocol/clientInfo":{"name":"curl","version":"0.0.0"}},"notifications":{"resourcesListChanged":true}}}'
```

```powershell
# Terminal 2: create a note; terminal 1 should print notifications/resources/list_changed
curl.exe -s -X POST http://127.0.0.1:8787/mcp -H "accept: application/json, text/event-stream" -H "content-type: application/json" -H "mcp-protocol-version: 2026-07-28" -H "mcp-method: tools/call" -H "mcp-name: create_note" -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{},"io.modelcontextprotocol/clientInfo":{"name":"curl","version":"0.0.0"}},"name":"create_note","arguments":{"text":"curl notification test"}}}'
```

Reading a resource over raw HTTP needs the URI in the `Mcp-Name` header as well as in the body:

```powershell
curl.exe -s -X POST http://127.0.0.1:8787/mcp -H "accept: application/json, text/event-stream" -H "content-type: application/json" -H "mcp-protocol-version: 2026-07-28" -H "mcp-method: resources/read" -H "mcp-name: note://<id>" -d '{"jsonrpc":"2.0","id":3,"method":"resources/read","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{},"io.modelcontextprotocol/clientInfo":{"name":"curl","version":"0.0.0"}},"uri":"note://<id>"}}'
```

## MCP Inspector verification

Partial. Earlier in this session (not re-run in the final verification, and no artifact was saved) the protocol was checked through Inspector-style CLI requests against the live endpoint: `tools/list` returned the four tools; `resources/list` was empty; `resources/read` read a note; `prompts/list` returned `summarize_notes`, and `prompts/get` worked with no argument and with `tag=deployment`. `get_note`, a populated `resources/list`, resource notifications and the Inspector web UI were not exercised, and no Inspector screenshot or log was saved. The submission item therefore stays open; the fallback for a client that does not show prompts (as the ChatGPT screenshot reports) still needs an Inspector screenshot showing `summarize_notes` being run.

## Client testing

- `claude.png` and `chatgpt.png` are both present and are valid PNG files (1219 × 739), but they are byte-for-byte the same image (SHA-256 `BF472D978AC5CEB17839F3F03D8689D734567B40B9C84791791347DACB5C6F42`). The image is a **ChatGPT** window, so there is no Claude evidence yet.
- The ChatGPT image shows the `Rizwanaledar1234` MCP integration: tools discovered, resources listed, a note created (`e973e835-…`), `get_note`, "Reading resource" / "The resource read worked", then the client reporting that it has no tool for listing or invoking MCP prompts ("I won't fake thi…"), and finally `delete_note`. It documents ChatGPT's current prompt limitation, but it does not show `summarize_notes` running or the `tag` focus hint.
- Desktop/CLI fallback: Claude Desktop and the Code-tab / `claude` CLI fallbacks were not used, so the primary Claude test is still missing. The MCP Inspector is the documented fallback for `summarize_notes`, because the ChatGPT screenshot reports that ChatGPT cannot invoke prompts.
- Consequence: the submission checklist items for Claude and for running the prompt in a client are **not** met. Do not claim them as done. To finish, run the note-attach and prompt flow in Claude and save a real `claude.png`; because ChatGPT cannot invoke prompts, use the MCP Inspector for the `summarize_notes` screenshot (or record the limitation exactly as above and still provide the Inspector evidence).

## Status

- [x] Existing Step 02 tools carried forward and available in Step 03 (`list_notes`, `get_note`, `create_note`, `delete_note`).
- [x] `note://{id}` resource template registered.
- [x] Resource listing and reading implemented.
- [x] Resource list-changed notifications after successful note creation and deletion, and no notification when deleting a missing note.
- [x] `summarize_notes` prompt registered with an optional `tag`.
- [x] Prompt argument validation and error cases tested.
- [x] Typecheck passes (`npm run typecheck` = `wrangler types && tsc`; latest run exit 0).
- [x] Vitest tests pass (latest run: 7 files, 60 tests passed).
- [x] Real-HTTP resource notification verifier passes (latest run: 3/3 scenarios).
- [x] Batch 3D.4 completed: the prompt `argsSchema` is now `z.object({ ... })`, and typecheck and tests were rerun after the change.
- [x] Final independent post-Batch 3D.4 review: PASS; no code changes were needed during the review.
- [ ] MCP Inspector verification completed and evidence recorded. **Partial:** CLI protocol checks only; no Inspector UI/screenshot, and notifications/populated list were not exercised in Inspector (see above).
- [ ] Claude client testing completed (note attached as a resource and `summarize_notes` run); `claude.png` saved. **Not met:** the file is a duplicate of the ChatGPT image (see Client testing).
- [ ] ChatGPT client testing completed; `chatgpt.png` saved, or the limitation/fallback documented. **Partial:** a real ChatGPT screenshot exists and documents that the client cannot list/invoke prompts; `summarize_notes` was not run there.
- [x] Step 03 deployed and the live `/mcp` URL verified.
- [ ] Fork synced with the bootcamp repo. **Local only:** local `main` has the upstream merge and is 4 ahead / 0 behind `upstream/main`, but `origin/main` has not been pushed (36 ahead / 0 behind).
- [ ] No secrets committed (`.dev.vars.example` only where needed). **Working tree:** no `.env`/`.dev.vars` files; the secret scan found only generic `password` field names inside generated `worker-configuration.d.ts`. Recheck after the commit.
- [ ] Final submission checklist completed.
- [ ] Git commit, tag (`step-03-done`) and push completed by me through GitHub Desktop.
- [ ] Submitted or updated through the bootcamp form.
- [x] Practice questions: learner reports answering all fifteen with ChatGPT. The exact selected letters and score are not available in this environment, so they are not reproduced here.

Final verification run (2026-12-12 local, 2026-12-11 UTC): `npm run typecheck` exit 0; `npm test` exit 0 with 7 Vitest files and 60 tests passed, then the real-HTTP notification verifier passed 3/3 (`create_note -> list_changed`, `delete_note(existing) -> list_changed`, `delete_note(missing) -> no list_changed`). The first verifier attempt failed with `ENOSPC` because the C: drive was nearly full; the npm cache was cleared (about 4.4 GB) and the verifier then passed. No source code changed for this. The independent post-Batch 3D.4 review remains PASS. Earlier Batch 3D.2/3D.3 evidence remains recorded in Problems and fixes.

## Deployment evidence

- Live MCP URL: https://learn-mcp-step-03.rizwanaledar1234.workers.dev/mcp
- Worker: `learn-mcp-step-03`
- Deployment version: `8c50c9fd-ce46-4971-ab92-de3e71cb7404`
- Production KV binding: `NOTES`
- Production KV namespace: `fd5a206cbc9d4e2481feb617270100ee`
- Deployment succeeded (`npm run deploy` exit 0).
- Live Streamable HTTP endpoint re-verified: `tools/list` returned the four tools; `prompts/list` returned `summarize_notes` with its `tag` argument; `resources/list` returned 0 notes; `create_note` returned an id; `resources/read` returned `text/plain` and the note text when the request also sent `Mcp-Name: note://<id>`; `prompts/get` worked with and without `tag`; `delete_note` returned true; a read after delete returned `-32602 Resource not found`; the final `resources/list` returned 0.
- Raw-HTTP detail: `resources/read` requires the note URI in the `Mcp-Name` header as well as in `params.uri`. A request without that header returns HTTP 400 ("the required Mcp-Name header is absent"). This is protocol behaviour, not a server failure; MCP clients set the header.
- Earlier live SSE subscription check: `subscriptions/listen` returned `text/event-stream`, the acknowledged event arrived, and `notifications/resources/list_changed` arrived with `subscriptionId` 900 after a create.
- Verification notes were deleted and cleanup confirmed: `resources/read` for both ids returned `-32602 Resource not found`, `list_notes` returned `count: 0`, and `resources/list` returned `count: 0`.

**Cloudflare KV eventual consistency:** an immediate `resources/list` after `create_note` returned a stale empty list while `resources/read` for the new id succeeded. This is expected KV list-cache propagation lag (up to about 60 seconds), not a deployment failure; the live list-changed notification was still delivered.

Grade target: 9.5/10, but any failed mandatory check means the step is not complete.

## What the AI may do

- Without asking: read repository files, propose plans, edit approved files inside this step, run checks and review diffs.
- Ask me first: install dependencies, change databases, deploy, publish, or perform anything that costs money.
- Never: commit or push, expose passwords or keys, modify another step without approval, or fabricate test results.
- Stop and tell me if: a check fails twice consecutively, or a change affects authentication, money, or another company's data.

## The plan

1. Inspect the official Step 03 README, AGENTS.md and previous step architecture.
2. Establish an isolated Step 03 project and KV namespace.
3. Implement Resources and verify list/read behavior.
4. Implement resource change notifications and verify using real HTTP requests.
5. Implement the `summarize_notes` Prompt with optional topic/focus hint.
6. Test prompt metadata, arguments, errors and regression behavior through MCP protocol requests.
7. Independently review the implementation and correct issues.
8. Verify the server using MCP Inspector.
9. Deploy Step 03 and test supported chat clients.
10. Complete submission evidence, review the final diff, and commit/tag/push through GitHub Desktop.

### Progress

- 1: done (Step 03 README, root AGENTS.md and the Step 02 architecture inspected).
- 2: done (`learn-mcp-step-03`; its own KV namespace id `fd5a206cbc9d4e2481feb617270100ee`, different from Step 02's `cf53c6b911d442bbaa569015a2a9ec96`).
- 3: done (resource template, `resources/list`, `resources/read`, tests).
- 4: done (notifications; real-HTTP verifier passes).
- 5: done (prompt registered; `tag` is a focus hint only).
- 6: done (9 protocol-level prompt tests pass).
- 7: review done (PASS WITH CORRECTIONS); the required `z.object()` correction was completed in Batch 3D.4, and the final post-Batch 3D.4 review returned PASS.
- 8: partial (CLI protocol checks only; no Inspector UI/screenshots, and notifications/populated list were not exercised in Inspector).
- 9: deployment done and live `/mcp` URL verified; chat-client testing partial (ChatGPT screenshot only; Claude evidence missing; prompt not run in a client).
- 10: pending.

## Problems and fixes

### Batch 3C — Resource notifications

- Initial `SELF.fetch` SSE notification tests encountered Workerd request-context errors.
- Actual two-request Wrangler HTTP testing demonstrated that notifications worked.
- The test approach was changed to a real-HTTP integration verifier.
- Cleanup and negative-notification assertions were improved.
- Final reported result: three real-HTTP notification scenarios passed.

### Batch 3D.2 — Prompt implementation

- Added `summarize_notes` with an optional `tag`.
- The `tag` is a focus hint, not a stored note tag or a KV filter.
- Added protocol-level prompt tests.
- Error behavior observed in the installed SDK:
  - invalid wire-level argument types: `-32603`;
  - invalid prompt schema arguments: `-32602`;
  - unknown prompt: `-32602`.

### Batch 3D.3 — Independent review

- Verdict: PASS WITH CORRECTIONS.
- Required correction: replace the deprecated raw-shape prompt `argsSchema` with `z.object({ ... })`.
- Recommended extra tests: tag trimming, empty-object arguments, and confirmation that prompt messages do not contain stored note bodies.
- Status at the time of this review: the required correction was not yet verified. It was completed in Batch 3D.4 and confirmed by the final post-Batch 3D.4 review (see below).

### Batch 3D.4 — Completed

- Replaced the deprecated raw-shape prompt argument schema with `z.object({ tag: ...optional() })` at `src/index.ts:55-63`.
- Reran verification after the change: `npx tsc --noEmit` exit 0; `npm test` 7 files and 60 tests passed; real-HTTP notification verifier 3/3 PASS.
- Independent post-Batch 3D.4 read-only review: PASS; no code changes were made during the review.

Completed: resource implementation, resource notification integration tests, prompt implementation, the `z.object()` correction and the independent reviews.

Current task: complete the remaining submission evidence (a real Claude screenshot and an Inspector screenshot showing the prompt). Code and tests are complete.

Next task: write the reflection, then commit/tag/push and submit; then start Step 04.

## Done by hand or skipped

- Git commit, push and tag: deliberately done by the learner in GitHub Desktop, not by the AI. Pending. The local upstream merge exists but has not been pushed.
- Live deployment: done (URL recorded above). Chat-client verification: partial — ChatGPT screenshot only; Claude evidence missing; the prompt was not run in a client.
- MCP Inspector verification: partial (CLI protocol checks only; no UI screenshots).
- Screenshots: files exist but are not two-client evidence; `claude.png` and `chatgpt.png` are identical.
- Disk: the npm cache was cleared to recover from `ENOSPC` during verification; no paid AI subscriptions or API credits were used.
- Any client limitations or manually performed checks will be documented with actual evidence.

## Remaining for submission

- A real Claude screenshot showing a note attached as a resource and `summarize_notes` run.
- An Inspector screenshot for `summarize_notes` (the ChatGPT screenshot reports it cannot invoke prompts), or an accepted limitation record.
- The three reflection lines in your own words (below).
- Push the local merge, commit/tag `step-03-done`, push, and submit through the form.

## Reflection

- What I learned: [I will complete this in my own words.]
- What was difficult and how I solved it: [I will complete this in my own words.]
- What I want to learn next: [I will complete this in my own words.]
