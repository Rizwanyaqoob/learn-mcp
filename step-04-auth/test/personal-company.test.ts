import { describe, expect, it } from "vitest";
import { env } from "cloudflare:test";
import { createAuth } from "../src/auth";
import type { Env } from "../src/env";

describe("first sign-in", () => {
  it("creates a personal company and an admin membership", async () => {
    const testEnv = env as unknown as Env;
    const auth = createAuth(testEnv, "http://localhost:8787");
    const email = `user-${crypto.randomUUID()}@example.test`;

    const result = await auth.api.signUpEmail({
      body: { email, password: "correct-horse-battery", name: "New User" },
    });

    const membership = await env.AUTH_DB.prepare(
      "SELECT organizationId, role FROM member WHERE userId = ?",
    )
      .bind(result.user.id)
      .first<{ organizationId: string; role: string }>();

    expect(membership).not.toBeNull();
    expect(membership?.role).toBe("admin");

    const organization = await env.AUTH_DB.prepare(
      "SELECT id, name FROM organization WHERE id = ?",
    )
      .bind(membership?.organizationId)
      .first<{ id: string; name: string }>();

    expect(organization).not.toBeNull();
    expect(organization?.name).toContain("New User");
  });

  it("does not create a second company when the hook runs again", async () => {
    const testEnv = env as unknown as Env;
    const auth = createAuth(testEnv, "http://localhost:8787");
    const email = `user-${crypto.randomUUID()}@example.test`;

    const result = await auth.api.signUpEmail({
      body: { email, password: "correct-horse-battery", name: "Repeat User" },
    });

    const count = await env.AUTH_DB.prepare(
      "SELECT COUNT(*) AS count FROM member WHERE userId = ?",
    )
      .bind(result.user.id)
      .first<{ count: number }>();

    expect(count?.count).toBe(1);
  });
});
