import { describe, expect, it } from "vitest";
import { env, SELF } from "cloudflare:test";
import { createAuth } from "../src/auth";
import type { Env } from "../src/env";

const PROTOCOL_VERSION = "2026-07-28";

type JsonRpcResponse = {
  jsonrpc: "2.0";
  id: number;
  result?: unknown;
  error?: { code: number; message: string };
};

function rpcBody(id: number, method: string, params: unknown = {}): string {
  return JSON.stringify({
    jsonrpc: "2.0",
    id,
    method,
    params: {
      ...(params as Record<string, unknown>),
      _meta: {
        "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
        "io.modelcontextprotocol/clientCapabilities": {},
        "io.modelcontextprotocol/clientInfo": { name: "mcp-auth-test", version: "0.0.0" },
      },
    },
  });
}

async function parseRpc(response: Response): Promise<JsonRpcResponse> {
  const text = await response.text();
  if ((response.headers.get("content-type") ?? "").includes("text/event-stream")) {
    const data = text
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice("data:".length).trim())
      .filter(Boolean)
      .join("");
    return JSON.parse(data) as JsonRpcResponse;
  }
  return JSON.parse(text) as JsonRpcResponse;
}

async function mintAccessToken(
  audience?: string,
): Promise<{ token: string; userId: string; orgId: string }> {
  const testEnv = env as unknown as Env;
  const auth = createAuth(testEnv, testEnv.BETTER_AUTH_URL);
  const email = `http-${crypto.randomUUID()}@example.test`;

  const signUp = await auth.api.signUpEmail({
    body: { email, password: "correct-horse-battery", name: "HTTP User" },
    asResponse: true,
  });
  const setCookie = signUp.headers.get("set-cookie");
  if (!setCookie) {
    throw new Error("sign-up did not set a session cookie");
  }
  const user = (await signUp.json()) as { user: { id: string } };

  const membership = await env.AUTH_DB.prepare(
    "SELECT organizationId FROM member WHERE userId = ? LIMIT 1",
  )
    .bind(user.user.id)
    .first<{ organizationId: string }>();
  if (!membership) {
    throw new Error("sign-up did not create a personal company");
  }

  const context = await auth.$context;
  const origin = testEnv.BETTER_AUTH_URL.replace(/\/+$/, "");
  const signed = await auth.api.signJWT({
    body: {
      payload: {
        sub: user.user.id,
        iss: context.baseURL,
        aud: audience ?? `${origin}/mcp`,
        azp: "mcp-auth-test-client",
        orgId: membership.organizationId,
      },
    },
    headers: { cookie: setCookie.split(";")[0] },
  });

  return {
    token: signed.token,
    userId: user.user.id,
    orgId: membership.organizationId,
  };
}

describe("MCP over HTTP with a verified token", () => {
  it("accepts a token minted for this resource and resolves the caller's company and role", async () => {
    const { token } = await mintAccessToken();

    const response = await SELF.fetch("https://example.test/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": PROTOCOL_VERSION,
        "mcp-method": "tools/list",
      },
      body: rpcBody(1, "tools/list"),
    });

    expect(response.status).toBe(200);
    const body = await parseRpc(response);
    expect(body.error).toBeUndefined();
    const tools = (body.result as { tools?: Array<{ name: string }> }).tools ?? [];
    const names = tools.map((tool) => tool.name);
    // The personal company's creator is an admin, and role comes from D1.
    expect(names).toContain("list_company_members");
  });

  it("scopes notes to the caller resolved from the token", async () => {
    const { token } = await mintAccessToken();
    const authHeaders = {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": PROTOCOL_VERSION,
    };

    const created = await SELF.fetch("https://example.test/mcp", {
      method: "POST",
      headers: { ...authHeaders, "mcp-method": "tools/call", "mcp-name": "create_note" },
      body: rpcBody(2, "tools/call", {
        name: "create_note",
        arguments: { text: "hello over http" },
      }),
    });
    expect(created.status).toBe(200);

    const listed = await SELF.fetch("https://example.test/mcp", {
      method: "POST",
      headers: { ...authHeaders, "mcp-method": "tools/call", "mcp-name": "list_notes" },
      body: rpcBody(3, "tools/call", { name: "list_notes", arguments: {} }),
    });
    expect(listed.status).toBe(200);

    const body = await parseRpc(listed);
    expect(body.error).toBeUndefined();
    const notes =
      (body.result as { structuredContent?: { notes?: Array<{ preview?: string }> } })
        .structuredContent?.notes ?? [];
    expect(notes.some((note) => (note.preview ?? "").includes("hello over http"))).toBe(true);
  });

  it("re-reads the role from D1, so a demotion applies to the next call", async () => {
    const { token, userId, orgId } = await mintAccessToken();

    await env.AUTH_DB.prepare(
      "UPDATE member SET role = 'member' WHERE userId = ? AND organizationId = ?",
    )
      .bind(userId, orgId)
      .run();

    const response = await SELF.fetch("https://example.test/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": PROTOCOL_VERSION,
        "mcp-method": "tools/call",
        "mcp-name": "list_company_members",
      },
      body: rpcBody(5, "tools/call", { name: "list_company_members", arguments: {} }),
    });

    expect(response.status).toBe(200);
    const body = await parseRpc(response);
    const result = body.result as {
      isError?: boolean;
      content?: Array<{ text?: string }>;
    };
    expect(result.isError).toBe(true);
    const text = result.content?.find((part) => part.text)?.text ?? "";
    expect(text).toContain("403");
  });

  it("refuses a token minted for a different resource", async () => {
    const { token } = await mintAccessToken("https://another-server.example/mcp");

    const response = await SELF.fetch("https://example.test/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": PROTOCOL_VERSION,
        "mcp-method": "tools/list",
      },
      body: rpcBody(4, "tools/list"),
    });

    expect(response.status).toBe(401);
  });
});
