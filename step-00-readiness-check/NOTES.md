# Step 00: Readiness Check — NOTES

## Tool versions

- Node.js: v24.22.3
- npm: 11.19.1
- Git: 2.44.0.windows.1
- Wrangler: 4.171.0
- OpenCode: 1.18.2

## Readiness checks

| Check | Passed? | What I read |
| --- | --- | --- |
| 1. Git and GitHub | In progress | Fork and clone verified. origin points to https://github.com/Rizwanyaqoob/learn-mcp.git; upstream points to https://github.com/panaversity/learn-mcp.git. Current branch is main, working tree is clean, and main...upstream/main is 0 0. GitHub Desktop shows the correct repository and branch with no changes. The NOTES.md diff review, commit, tag and push are still pending. |
| 2. The terminal | Passed | Verified Node.js v24.22.3, npm 11.19.1, Git 2.44.0.windows.1 and Wrangler 4.171.0. Set STOCKROOM_ENV=dev in PowerShell and read it back successfully. A new PowerShell window has no value because the variable was scoped to the original process. |
| 3. Reading TypeScript | Passed | A quantity of 2.5 fails the whole-number validation. await waits for the Promise returned by fetch. A 404 response produces { ok: false, message: "Stock service answered 404" }. |
| 4. HTTP, JSON and APIs | Passed | A valid GitHub repository request returned HTTP 200, application/json; charset=utf-8, and default_branch: main. A request for a non-existent repository returned HTTP 404 Not Found. |
| 5. SQL basics | Passed | The expected query result is one row: Karachi Foods \| 500. The `WHERE o.total > 100` condition excludes order 12 before the remaining orders are grouped and summed. |
| 6. Keeping secrets safe | Passed | Verified .gitignore exclusions for .dev.vars and environment files. A Worker reads NEON_URL locally from .dev.vars and in production through npx wrangler secret put NEON_URL. If a real key is exposed, create a replacement and revoke the old key; deleting the Git commit alone is insufficient. |
| 7. Working with Claude in a Claude project | Adapted — OpenCode verified; Claude-specific checks not performed | Used OpenCode 1.18.2 as the documented zero-cost alternative. OpenCode successfully read the repository instructions and Step 00 documentation. Its permission configuration was inspected: file edits and Bash commands require approval; sensitive environment-file reads are denied; Git commit, tag and push commands are denied. Claude Project-specific setup and skill checks were not performed. |

## Reflection

- What I learned: I learned how to fork a repository on GitHub and understood the basic GitHub workflow. I also learned some TypeScript fundamentals.
- What was hard and how I got past it: Understanding TypeScript basics was challenging. I worked through the concepts and practised them using practical scenarios with ChatGPT.
- What I will learn next on my own: I plan to revise React and learn more about MCP architecture and Cloudflare.
