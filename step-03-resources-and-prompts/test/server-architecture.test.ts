import { describe, expect, it } from "vitest";
import source from "../src/index.ts?raw";

describe("server architecture (source evidence)", () => {
  it("keeps a stateless module-scope handler and a fresh McpServer per request", () => {
    expect(source).toContain('import { createMcpHandler } from "agents/mcp/server"');
    expect(source).toMatch(/import\s*\{[\s\S]*\bMcpServer\b[\s\S]*\}\s*from\s*"@modelcontextprotocol\/server"/);
    expect(source).toContain('import { env } from "cloudflare:workers"');

    // Module-scope handler (not inside fetch/createServer).
    expect(source).toMatch(/\nconst handler = createMcpHandler\(\(\) => createServer\(\), \{\n\s*route: "\/mcp",/);

    // Per-request factory creates a fresh server.
    expect(source).toMatch(/function createServer\(\): McpServer \{[\s\S]*const server = new McpServer\(/);
    expect(source).toMatch(/createMcpHandler\(\(\) => createServer\(\)/);
  });

  it("keeps the MCP server identity as learn-mcp-step-03", () => {
    expect(source).toContain('name: "learn-mcp-step-03"');
  });

  it("registers all four notes tools and stores notes in the KV binding", () => {
    expect(source).toMatch(/function createServer[\s\S]*registerTool\(\s*"list_notes"/);
    expect(source).toMatch(/function createServer[\s\S]*registerTool\(\s*"get_note"/);
    expect(source).toMatch(/function createServer[\s\S]*registerTool\(\s*"create_note"/);
    expect(source).toMatch(/function createServer[\s\S]*registerTool\(\s*"delete_note"/);

    // Reads and writes go through the shared KV store, never Worker memory.
    expect(source).toContain("env.NOTES.get");
    expect(source).toContain("env.NOTES.put");
    expect(source).toContain("env.NOTES.delete");
  });

  it("registers the note://{id} resource template in createServer", () => {
    expect(source).toMatch(/function createServer[\s\S]*registerResource\(\s*"note"/);
    expect(source).toContain('new ResourceTemplate("note://{id}"');
  });

  it("marks the delete tool destructive and the read tools read-only", () => {
    expect(source).toMatch(/"delete_note"[\s\S]*destructiveHint: true/);
    expect(source).toMatch(/"delete_note"[\s\S]*readOnlyHint: false/);
    expect(source).toMatch(/"create_note"[\s\S]*idempotentHint: false/);
  });

  it("does not keep application state in memory", () => {
    // No in-memory Map cache and no request-scoped module state.
    expect(source).not.toMatch(/new Map\(/);
    expect(source).not.toMatch(/\b(let|var)\s+(current|last|request|session|user)\b/i);
  });

  it("avoids deprecated or disallowed patterns", () => {
    expect(source).not.toContain("McpAgent");
    expect(source).not.toContain("@modelcontextprotocol/sdk");
    expect(source).not.toContain('allowedOriginHostnames: "*"');
  });
});
