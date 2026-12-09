import { beforeEach, describe, expect, it } from "vitest";
import {
  callTool,
  clearStoredNotes,
  expectToolResult,
  putStoredNote,
  resultToolText,
} from "./mcp-test-utils";

describe("notes concurrency (read-only)", () => {
  beforeEach(async () => {
    await clearStoredNotes();
  });

  it("handles 20 concurrent get_note calls without cross-request leakage", async () => {
    const ids = Array.from({ length: 20 }, (_, i) => `note-${String(i + 1).padStart(2, "0")}`);
    await Promise.all(ids.map((id) => putStoredNote(id, `text for ${id}`)));

    const messages = await Promise.all(ids.map((id, index) => callTool("get_note", { id }, 2000 + index)));

    expect(messages).toHaveLength(20);

    messages.forEach((message, index) => {
      const id = ids[index];
      const result = expectToolResult(message);

      expect(result.isError).not.toBe(true);
      expect(result.structuredContent).toMatchObject({ id, text: `text for ${id}` });
      expect(resultToolText(result)).toContain(`text for ${id}`);

      for (const otherId of ids) {
        if (otherId !== id) {
          expect(result.structuredContent?.text).not.toBe(`text for ${otherId}`);
        }
      }
    });

    const responseIds = messages.map((message) => message.id);
    expect(new Set(responseIds).size).toBe(20);
  });

  it("handles concurrent list_notes calls consistently", async () => {
    await putStoredNote("note-1", "alpha");
    await putStoredNote("note-2", "bravo");

    const messages = await Promise.all(
      Array.from({ length: 10 }, (_, i) => callTool("list_notes", {}, 3000 + i)),
    );

    for (const message of messages) {
      const result = expectToolResult(message);
      const structured = result.structuredContent as { count: number; notes: Array<{ id: string }> };
      expect(structured.count).toBe(2);
      expect(structured.notes.map((note) => note.id).sort()).toEqual(["note-1", "note-2"]);
    }
  });
});

describe("notes concurrency (writes)", () => {
  beforeEach(async () => {
    await clearStoredNotes();
  });

  it("handles two concurrent deletes of the same note without assuming atomicity", async () => {
    await putStoredNote("note-race", "race me");

    const messages = await Promise.all([
      callTool("delete_note", { id: "note-race" }, 5000),
      callTool("delete_note", { id: "note-race" }, 5001),
    ]);

    let successCount = 0;
    let notFoundCount = 0;

    for (const message of messages) {
      if (message.error) {
        throw new Error(`Unexpected JSON-RPC error: ${JSON.stringify(message.error)}`);
      }
      const result = expectToolResult(message);
      if (result.isError) {
        // KV is not transactional, so a losing request may see the note gone.
        expect(resultToolText(result)).toMatch(/no note found/i);
        notFoundCount += 1;
      } else {
        expect(result.structuredContent).toMatchObject({ id: "note-race", deleted: true });
        successCount += 1;
      }
    }

    expect(successCount + notFoundCount).toBe(2);
    expect(successCount).toBeGreaterThanOrEqual(1);

    // Whatever the interleaving, the note must be gone afterwards.
    const after = expectToolResult(await callTool("get_note", { id: "note-race" }, 5002));
    expect(after.isError).toBe(true);
    expect(resultToolText(after)).toMatch(/no note found/i);
  });
});
