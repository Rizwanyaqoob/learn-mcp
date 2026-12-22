import { describe, expect, it } from "vitest";
import { SELF } from "cloudflare:test";

const MCP_ROUTE = "/mcp";
const PROTOCOL_VERSION = "2026-07-28";

function toolsListBody(id: number): string {
  return JSON.stringify({
    jsonrpc: "2.0",
    id,
    method: "tools/list",
    params: {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
        "io.modelcontextprotocol/clientCapabilities": {},
        "io.modelcontextprotocol/clientInfo": { name: "auth-gate-test", version: "0.0.0" },
      },
    },
  });
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": PROTOCOL_VERSION,
    "mcp-method": "tools/list",
    ...extra,
  };
}

describe("MCP authorization gate", () => {
  it("answers a request with no token with a 401 that points at the protected-resource metadata", async () => {
    const response = await SELF.fetch(`https://example.test${MCP_ROUTE}`, {
      method: "POST",
      headers: headers(),
      body: toolsListBody(1),
    });

    expect(response.status).toBe(401);
    const challenge = response.headers.get("www-authenticate") ?? "";
    expect(challenge.toLowerCase()).toContain("bearer");
    expect(challenge.toLowerCase()).toContain("resource_metadata");
  });

  it("rejects an invalid bearer token with 401", async () => {
    const response = await SELF.fetch(`https://example.test${MCP_ROUTE}`, {
      method: "POST",
      headers: headers({ authorization: "Bearer not-a-real-token" }),
      body: toolsListBody(2),
    });

    expect(response.status).toBe(401);
    expect((response.headers.get("www-authenticate") ?? "").toLowerCase()).toContain("bearer");
  });

  it("lets CORS preflight through without a token", async () => {
    const response = await SELF.fetch(`https://example.test${MCP_ROUTE}`, {
      method: "OPTIONS",
      headers: {
        origin: "https://claude.ai",
        "access-control-request-method": "POST",
      },
    });

    expect(response.status).not.toBe(401);
  });
});
