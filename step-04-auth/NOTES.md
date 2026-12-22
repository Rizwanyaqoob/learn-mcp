Live MCP URL: https://learn-mcp-step-04.rizwanaledar1234.workers.dev/mcp

# Step 04 — Adding Authorization with Better Auth and D1: Notes

## What I built

Step 04 protects the Step 03 notes server with OAuth. Every request to `/mcp` must now carry a valid access token, and every tool handler receives the signed-in user's identity resolved from that token.

- Better Auth runs inside the Worker and stores users, sessions, OAuth clients and company membership in the `learn-mcp-step-04-auth` D1 database.
- The MCP plugin (`@better-auth/mcp`) is the OAuth 2.1 authorization server. The `jwt()` plugin provides signing keys and JWKS; `@better-auth/cimd` handles Client ID Metadata Documents with the `mcp-2026-07-28` profile.
- Dynamic Client Registration is enabled as a fallback for older clients, with unauthenticated public-client registration and `application_type: "infer"` for loopback and custom-scheme callbacks.
- The `organization()` plugin models companies (tenants), members and roles. On a user's first sign-up, a database hook creates a personal company and makes that user its `admin`.
- `/mcp` is protected by `requireMcpAuth`. Without a token it returns `401` with a `WWW-Authenticate` header pointing to the protected-resource metadata. A token minted for another resource is refused.
- The signed-in user's company and role are re-read from the `member` table in D1 on every request. A removal or demotion takes effect on the next call; the role inside the token is only a hint.
- Notes stay in Workers KV, but every key is prefixed with the verified company and user: `org:<orgId>:user:<userId>:note:<noteId>`. One user cannot list, read, delete or discover another user's notes, even inside the same company or with the same user ID in another company.
- `list_company_members` is an admin-only tool. A member gets a clear 403-style error, and the role is checked in the handler on every call.
- The resources (`note://{id}`) and the `summarize_notes` prompt from Step 03 remain, now scoped to the authenticated user.

## OAuth flow

1. A client sends a request to `/mcp` with no token and gets `401` plus the resource metadata URL.
2. The client reads `/.well-known/oauth-protected-resource/mcp`, which names the authorization server at `https://learn-mcp-step-04.rizwanaledar1234.workers.dev/api/auth`.
3. The client reads the authorization-server metadata and identifies itself with a Client ID Metadata Document (Claude: `https://claude.ai/oauth/mcp-oauth-client-metadata`, ChatGPT: `https://chatgpt.com/oauth/client.json`). Dynamic Client Registration is available as a fallback.
4. The client opens `/api/auth/oauth2/authorize`, which redirects to `/sign-in` for a user without a session.
5. The user signs in or creates an account, then approves the request on `/consent`.
6. The client receives an authorization code, exchanges it for a resource-bound access token, and sends `Authorization: Bearer <token>` on MCP requests.
7. `/mcp` verifies the token's issuer, audience and expiry, re-reads membership and role from D1, and only then runs the tool.

## Security decisions

- **Tenant and user come from the verified token.** No tool, resource or prompt accepts a company or user ID as input.
- **Roles are checked at run time.** `list_company_members` checks the role re-read from D1 on each call; hiding a tool from a list is not the control.
- **KV keys are tenant-scoped.** The prefix is built only from `identity` after token verification, so guessing a note ID does not cross users or companies.
- **Secrets stay out of Git.** `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` are secret bindings. Local values live in the git-ignored `.dev.vars`; only `.dev.vars.example` with placeholders is committed.
- **CIMD fetch refuses redirects.** The Workers transport only allows HTTPS URLs without embedded credentials, uses `redirect: "manual"`, rejects 301/302/303/307/308, and passes 304 Not Modified through for conditional revalidation.
- **DCR is a deliberate fallback.** It is deprecated in MCP 2026-07-28 and lets anyone register a public client, but a registered client cannot call a tool until a person signs in and consents. CIMD is preferred by both Claude and ChatGPT.

## How to run and test

Run these commands from inside `step-04-auth/`:

```bash
npm install
npm run typecheck   # cf workers types && tsc
npm test            # vitest run (7 files, 28 tests)
npm run dev         # local Worker
npm run deploy      # deploy learn-mcp-step-04
```

Local secrets: copy `.dev.vars.example` to `.dev.vars` and set a long random `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL=http://localhost:5173`.

Deployed secrets (run by the learner in their own terminal, never pasted into chat):

```bash
cf workers secrets update BETTER_AUTH_SECRET
cf workers secrets update BETTER_AUTH_URL
```

D1 migrations:

```bash
cf d1 migrations apply <database-id> --local
cf d1 migrations apply <database-id>
```

## Verification evidence

Verified on 23 December 2026:

- `npm run typecheck`: exit 0.
- Vitest: 7 test files, 28 tests passed.
- Live `/mcp` without a token returns `401` with:
  `WWW-Authenticate: Bearer resource_metadata="https://learn-mcp-step-04.rizwanaledar1234.workers.dev/.well-known/oauth-protected-resource/mcp"`.
- Live `/.well-known/oauth-protected-resource/mcp` returns `200` with resource `https://learn-mcp-step-04.rizwanaledar1234.workers.dev/mcp` and authorization server `https://learn-mcp-step-04.rizwanaledar1234.workers.dev/api/auth`.
- Live `/api/auth/.well-known/oauth-authorization-server` returns `200` with issuer, authorization, token, JWKS, registration and introspection endpoints.
- Live metadata includes `registration_endpoint: https://learn-mcp-step-04.rizwanaledar1234.workers.dev/api/auth/oauth2/register`, so the DCR fallback is active.
- `https://chatgpt.com/oauth/client.json` and `https://claude.ai/oauth/mcp-oauth-client-metadata` are reachable and return `200` with client metadata documents.
- No secrets are committed; `.dev.vars` and local Cloudflare state are ignored.

## Client testing

### Claude

- [x] Added `https://learn-mcp-step-04.rizwanaledar1234.workers.dev/mcp` as a custom connector and completed sign-in and consent.
- [x] Tested the notes tools end to end in Claude: `create_note` created a note saying "hello", `list_notes` showed the notes, and `get_note` read the new note back.
- [x] Saved evidence as `claude.png` (also kept as `claude_step04.png`).

### ChatGPT

- [x] Added `https://learn-mcp-step-04.rizwanaledar1234.workers.dev/mcp` as a custom MCP server in ChatGPT and completed sign-in and consent.
- [x] Tested the notes tools in ChatGPT: `create_note` created a verification note, `list_notes` returned it with its ID and preview, and the connector confirmed the created note appeared.
- [x] Saved evidence as `chatgpt.png` (also kept as `chatgpt_step04.png`).

### Project defence

- [ ] Record a short video (up to five minutes): it works, one tool end to end, one tenant-isolation decision, one change you made.
- [ ] Add the video link here: `[project defence link]`

## Known limitations (Step 04 scope)

- Email and password sign-in is the only sign-in method shown on the built-in pages. Optional SSO through `@better-auth/sso` was not added.
- Notes remain in Workers KV (eventually consistent); business data moves to Neon with row-level security in Steps 5 and 6.
- DCR is enabled only as a fallback for older clients; CIMD is preferred.
- D1 is used for auth data only.

## Status checklist

- [x] Step 03 code copied into `step-04-auth/` and renamed for `learn-mcp-step-04`.
- [x] D1 auth database created and bound as `AUTH_DB`; migrations generated and applied.
- [x] Better Auth configured with `mcp()`, `cimd()`, `jwt()` and `organization()`.
- [x] DCR fallback enabled for older clients.
- [x] OAuth discovery metadata served at the well-known endpoints.
- [x] `/mcp` protected; missing or invalid token returns 401 with discovery info.
- [x] User, company and role resolved from the verified token; membership and role re-read from D1 per request.
- [x] Personal company created on first sign-up with the user as admin.
- [x] Notes KV keys prefixed with `org:<orgId>:user:<userId>:note:<id>`.
- [x] Admin-only `list_company_members` with role check in the handler.
- [x] Cross-user and cross-company isolation tests pass.
- [x] Typecheck passes.
- [x] All 28 tests pass.
- [x] Live `/mcp` returns 401 with correct `WWW-Authenticate` and discovery works.
- [x] No secrets committed.
- [x] Claude sign-in and notes test completed; `claude.png` saved.
- [x] ChatGPT sign-in and notes test completed; `chatgpt.png` saved.
- [ ] Project defence recorded and link added above.
- [x] `NOTES.md` reflection written in my own words below.
- [ ] Tagged `step-04-done` and pushed in GitHub Desktop.
- [ ] Submission form updated with Step 4 and the live URL.

## Reflection

- **What I learned:** I learned authentication and authorization for MCP, the architecture of authentication, and how to test an MCP server with OAuth.
- **What was hard and how I got past it:** I tested authentication multiple times with Claude and ChatGPT, but the server did not respond. My coding agent tested it again, deeply analysed the packaging and checked the code again, and then found and solved the problem in the authentication architecture.
- **What I will learn next on my own:** I am eager to learn new features to add to MCP.
