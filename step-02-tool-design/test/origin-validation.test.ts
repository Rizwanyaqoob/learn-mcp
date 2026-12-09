import { describe, expect, it } from "vitest";
import { SELF } from "cloudflare:test";
import { MCP_ROUTE, findMessageById, mcpPost, PROTOCOL_VERSION } from "./mcp-test-utils";

describe("Origin validation", () => {
  it("rejects a disallowed browser Origin with HTTP 403", async () => {
    const response = await SELF.fetch(`https://example.test${MCP_ROUTE}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": PROTOCOL_VERSION,
        "mcp-method": "tools/list",
        origin: "https://evil.example",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 200,
        method: "tools/list",
        params: {
          _meta: {
            "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
            "io.modelcontextprotocol/clientCapabilities": {},
            "io.modelcontextprotocol/clientInfo": { name: "origin-test", version: "0.0.0" },
          },
        },
      }),
    });

    const body = await response.text();
    expect(response.status).toBe(403);
    expect(body.toLowerCase()).toContain("origin");
  });

  it("allows a request with no Origin header (non-browser MCP client)", async () => {
    const { response, messages } = await mcpPost(
      {
        jsonrpc: "2.0",
        id: 201,
        method: "tools/list",
        params: {
          _meta: {
            "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
            "io.modelcontextprotocol/clientCapabilities": {},
            "io.modelcontextprotocol/clientInfo": { name: "origin-test", version: "0.0.0" },
          },
        },
      },
      { "mcp-method": "tools/list" },
    );

    expect(response.status).toBe(200);

    const message = findMessageById(messages, 201);
    expect(message).toBeDefined();
    expect(message?.error).toBeUndefined();

    const result = message?.result as { tools?: Array<{ name: string }> } | undefined;
    const toolNames = (result?.tools ?? []).map((tool) => tool.name);
    expect(toolNames).toContain("list_notes");
    expect(toolNames).toContain("get_note");
  });
});
