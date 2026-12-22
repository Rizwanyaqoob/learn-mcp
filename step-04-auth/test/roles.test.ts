import { describe, expect, it } from "vitest";
import { env } from "cloudflare:test";
import { connect, structured, testIdentity } from "./helpers";

async function seedMember(
  orgId: string,
  userId: string,
  role: string,
  email: string,
  name: string,
): Promise<void> {
  const now = new Date().toISOString();
  await env.AUTH_DB.batch([
    env.AUTH_DB.prepare(
      'INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)',
    ).bind(userId, name, email, now, now),
    env.AUTH_DB.prepare(
      'INSERT OR IGNORE INTO "organization" (id, name, slug, createdAt) VALUES (?, ?, ?, ?)',
    ).bind(orgId, `Company ${orgId}`, `slug-${orgId}`, now),
    env.AUTH_DB.prepare(
      'INSERT INTO "member" (id, organizationId, userId, role, createdAt) VALUES (?, ?, ?, ?, ?)',
    ).bind(crypto.randomUUID(), orgId, userId, role, now),
  ]);
}

describe("role checks", () => {
  it("lets an admin list the company's members", async () => {
    await seedMember("org-roles", "admin-user", "admin", "admin@example.test", "Ada Admin");
    await seedMember("org-roles", "member-user", "member", "member@example.test", "Mo Member");

    const admin = await connect(
      testIdentity({ userId: "admin-user", orgId: "org-roles", role: "admin" }),
    );

    try {
      const result = await admin.client.callTool({ name: "list_company_members", arguments: {} });
      expect(result.isError).toBeFalsy();

      const body = structured<{ members: Array<{ userId: string; role: string }>; count: number }>(
        result,
      );
      expect(body.count).toBe(2);
      expect(body.members.map((member) => member.userId).sort()).toEqual([
        "admin-user",
        "member-user",
      ]);
    } finally {
      await admin.close();
    }
  });

  it("returns a 403-style error to a member", async () => {
    const member = await connect(
      testIdentity({ userId: "member-user", orgId: "org-roles", role: "member" }),
    );

    try {
      const result = await member.client.callTool({
        name: "list_company_members",
        arguments: {},
      });
      expect(result.isError).toBe(true);

      const text = result.content?.find((part) => part.type === "text")?.text ?? "";
      expect(text).toContain("403");
    } finally {
      await member.close();
    }
  });
});
