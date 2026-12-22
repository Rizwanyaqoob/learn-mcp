import { describe, expect, it } from "vitest";
import { connect, structured, testIdentity } from "./helpers";

describe("tenant isolation", () => {
  it("does not let one user read another user's notes", async () => {
    const alice = await connect(testIdentity({ userId: "alice", orgId: "org-a" }));
    const bob = await connect(testIdentity({ userId: "bob", orgId: "org-a" }));

    try {
      const created = await alice.client.callTool({
        name: "create_note",
        arguments: { text: "Alice's private note" },
      });
      const { id } = structured<{ id: string }>(created);

      const bobList = await bob.client.callTool({ name: "list_notes", arguments: {} });
      expect(structured<{ count: number }>(bobList).count).toBe(0);

      const bobGet = await bob.client.callTool({ name: "get_note", arguments: { id } });
      expect(bobGet.isError).toBe(true);

      await expect(bob.client.readResource({ uri: `note://${id}` })).rejects.toThrow();
    } finally {
      await alice.close();
      await bob.close();
    }
  });

  it("keeps notes apart across companies even when the user id is the same", async () => {
    const companyA = await connect(testIdentity({ userId: "same-user", orgId: "org-a" }));
    const companyB = await connect(testIdentity({ userId: "same-user", orgId: "org-b" }));

    try {
      const created = await companyA.client.callTool({
        name: "create_note",
        arguments: { text: "Company A only" },
      });
      const { id } = structured<{ id: string }>(created);

      const listB = await companyB.client.callTool({ name: "list_notes", arguments: {} });
      expect(structured<{ count: number }>(listB).count).toBe(0);

      const getB = await companyB.client.callTool({ name: "get_note", arguments: { id } });
      expect(getB.isError).toBe(true);
    } finally {
      await companyA.close();
      await companyB.close();
    }
  });

  it("still returns the owner's own notes and resources", async () => {
    const owner = await connect(testIdentity({ userId: "owner", orgId: "org-a" }));

    try {
      const created = await owner.client.callTool({
        name: "create_note",
        arguments: { text: "Remember the milk" },
      });
      const { id } = structured<{ id: string }>(created);

      const list = await owner.client.callTool({ name: "list_notes", arguments: {} });
      expect(structured<{ count: number }>(list).count).toBe(1);

      const resource = await owner.client.readResource({ uri: `note://${id}` });
      const content = resource.contents[0];
      expect(content !== undefined && "text" in content ? content.text : undefined).toBe(
        "Remember the milk",
      );
    } finally {
      await owner.close();
    }
  });
});
