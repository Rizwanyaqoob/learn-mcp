import { describe, expect, it } from "vitest";
import source from "../src/index.ts?raw";

describe("server architecture (source evidence)", () => {
  it("creates a stateless handler at module scope and a fresh McpServer per request", () => {
    expect(source).toContain('import { createMcpHandler } from "agents/mcp/server"');
    expect(source).toContain('import { McpServer } from "@modelcontextprotocol/server"');

    // Module-scope handler (not inside fetch/createServer).
    expect(source).toMatch(/\nconst handler = createMcpHandler\(\(\) => createServer\(\), \{\n\s*route: "\/mcp",/);

    // Per-request factory creates a fresh server.
    expect(source).toMatch(/function createServer\(\): McpServer \{[\s\S]*const server = new McpServer\(/);
    expect(source).toMatch(/createMcpHandler\(\(\) => createServer\(\)/);

    // Both tools are registered on the server created by the factory.
    expect(source).toMatch(/function createServer[\s\S]*registerTool\(\s*"greet"/);
    expect(source).toMatch(/function createServer[\s\S]*registerTool\(\s*"get_time"/);

    // No mutable request-scoped module state.
    expect(source).not.toMatch(/\b(let|var)\s+(current|last|request|session|user)\b/i);

    // Guardrails.
    expect(source).not.toContain("McpAgent");
    expect(source).not.toContain("@modelcontextprotocol/sdk");
    expect(source).not.toContain('allowedOriginHostnames: "*"');
  });
});
