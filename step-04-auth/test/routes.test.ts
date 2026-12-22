import { describe, expect, it } from "vitest";
import { SELF } from "cloudflare:test";

describe("worker routes", () => {
  it("serves the sign-in page", async () => {
    const response = await SELF.fetch("https://example.test/sign-in");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type") ?? "").toContain("text/html");
    expect(response.headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const html = await response.text();
    expect(html).toContain("Sign in to Stockroom Notes");
  });

  it("refuses a consent request that was not signed by the server", async () => {
    const response = await SELF.fetch("https://example.test/consent?client_id=made-up");

    expect(response.status).toBe(400);
    expect(response.headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    const html = await response.text();
    expect(html.toLowerCase()).toContain("invalid or has expired");
  });

  it("exposes Better Auth's health endpoint", async () => {
    const response = await SELF.fetch("https://example.test/api/auth/ok");

    expect(response.status).toBe(200);
  });

  it("serves the protected-resource metadata MCP clients discover", async () => {
    const response = await SELF.fetch(
      "https://example.test/.well-known/oauth-protected-resource/mcp",
    );

    expect(response.status).toBe(200);
    const metadata = (await response.json()) as {
      resource?: string;
      authorization_servers?: string[];
    };
    expect(metadata.resource ?? "").toContain("/mcp");
    expect(metadata.authorization_servers?.length ?? 0).toBeGreaterThan(0);
  });

  it("serves the authorization-server metadata clients fetch next", async () => {
    const response = await SELF.fetch(
      "https://example.test/api/auth/.well-known/oauth-authorization-server",
    );

    expect(response.status).toBe(200);
    const metadata = (await response.json()) as { issuer?: string };
    expect(metadata.issuer).toBeTruthy();
  });
});
