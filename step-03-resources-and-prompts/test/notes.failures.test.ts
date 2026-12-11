import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "cloudflare:workers";
import {
  NOTES_KEY_PREFIX,
  callTool,
  clearStoredNotes,
  expectToolResult,
  putStoredNote,
  resultToolText,
  type JsonRpcResponse,
} from "./mcp-test-utils";

function expectToolErrorText(message: JsonRpcResponse): string {
  if (message.error) {
    return message.error.message;
  }
  const result = expectToolResult(message);
  expect(result.isError).toBe(true);
  return resultToolText(result);
}

function failKv(method: "get" | "list" | "put" | "delete") {
  // The server reads the same binding object, so spying on it here injects a
  // storage failure on the next call without changing the tool code.
  return vi.spyOn(env.NOTES, method).mockRejectedValue(new Error("internal-kv-failure"));
}

type NotesListStructured = {
  notes: Array<{ id: string; preview: string; length: number }>;
  count: number;
  cursor: string | null;
  hasMore: boolean;
};

describe("notes tool storage failures", () => {
  beforeEach(async () => {
    await clearStoredNotes();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns a recoverable error when get_note cannot read from KV", async () => {
    failKv("get");

    const message = await callTool("get_note", { id: "note-1" }, 600);
    const text = expectToolErrorText(message);

    expect(text).toMatch(/temporarily unavailable/i);
    expect(text).not.toMatch(/no note found/i);
    expect(text).not.toContain("internal-kv-failure");
  });

  it("returns a recoverable error when list_notes cannot list KV keys", async () => {
    failKv("list");

    const message = await callTool("list_notes", {}, 601);
    const text = expectToolErrorText(message);

    expect(text).toMatch(/temporarily unavailable/i);
    expect(text).not.toContain("internal-kv-failure");
  });

  it("returns a recoverable error when list_notes cannot read a note value", async () => {
    await putStoredNote("note-1", "alpha");
    failKv("get");

    const message = await callTool("list_notes", {}, 602);
    const text = expectToolErrorText(message);

    expect(text).toMatch(/temporarily unavailable/i);
    expect(text).not.toContain("internal-kv-failure");
  });

  it("returns a recoverable error when create_note cannot write to KV", async () => {
    failKv("put");

    const message = await callTool("create_note", { text: "will not save" }, 603);
    const text = expectToolErrorText(message);

    expect(text).toMatch(/temporarily unavailable/i);
    expect(text).not.toContain("internal-kv-failure");
  });

  it("returns a recoverable error when delete_note cannot read the note first", async () => {
    await putStoredNote("note-1", "alpha");
    failKv("get");

    const message = await callTool("delete_note", { id: "note-1" }, 604);
    const text = expectToolErrorText(message);

    expect(text).toMatch(/temporarily unavailable/i);
    expect(text).not.toMatch(/no note found/i);
    expect(text).not.toContain("internal-kv-failure");
  });

  it("returns a recoverable error when delete_note cannot delete the note", async () => {
    await putStoredNote("note-1", "alpha");
    failKv("delete");

    const message = await callTool("delete_note", { id: "note-1" }, 605);
    const text = expectToolErrorText(message);

    expect(text).toMatch(/temporarily unavailable/i);
    expect(text).not.toContain("internal-kv-failure");

    // The note was not actually removed, so it can still be read.
    const readBack = await callTool("get_note", { id: "note-1" }, 606);
    expect(expectToolResult(readBack).structuredContent).toMatchObject({ id: "note-1", text: "alpha" });
  });

  it("keeps a genuine missing-note error distinct from a storage failure", async () => {
    const missing = await callTool("get_note", { id: "absent-note" }, 607);
    const missingText = expectToolErrorText(missing);
    expect(missingText).toMatch(/no note found/i);
    expect(missingText).not.toMatch(/temporarily unavailable/i);
  });
});

describe("notes tool malformed stored data", () => {
  beforeEach(async () => {
    await clearStoredNotes();
  });

  it("treats a corrupt stored value as a missing note instead of crashing", async () => {
    await env.NOTES.put(`${NOTES_KEY_PREFIX}corrupt`, "{ this is not json");

    const message = await callTool("get_note", { id: "corrupt" }, 610);
    const text = expectToolErrorText(message);

    expect(text).toMatch(/no note found/i);
    expect(text).not.toMatch(/temporarily unavailable/i);
  });

  it("treats a structurally invalid stored value as a missing note", async () => {
    await env.NOTES.put(`${NOTES_KEY_PREFIX}partial`, JSON.stringify({ id: "partial" }));

    const message = await callTool("get_note", { id: "partial" }, 611);
    expect(expectToolErrorText(message)).toMatch(/no note found/i);
  });

  it("skips corrupt stored values when listing notes", async () => {
    await env.NOTES.put(`${NOTES_KEY_PREFIX}corrupt`, "not json");
    await putStoredNote("good-1", "a real note");

    const message = await callTool("list_notes", {}, 612);
    const structured = expectToolResult(message).structuredContent as NotesListStructured;

    expect(structured.count).toBe(1);
    expect(structured.notes.map((note) => note.id)).toEqual(["good-1"]);
  });
});

describe("notes tool input boundaries and key safety", () => {
  beforeEach(async () => {
    await clearStoredNotes();
  });

  it("rejects list_notes limits outside 1 to 100 and empty cursors", async () => {
    const tooSmall = await callTool("list_notes", { limit: 0 }, 620);
    expect(expectToolErrorText(tooSmall).toLowerCase()).toMatch(/limit/i);

    const tooLarge = await callTool("list_notes", { limit: 101 }, 621);
    expect(expectToolErrorText(tooLarge).toLowerCase()).toMatch(/limit/i);

    const emptyCursor = await callTool("list_notes", { cursor: "" }, 622);
    expect(expectToolErrorText(emptyCursor).toLowerCase()).toMatch(/cursor/i);
  });

  it("rejects ids that could leave the note key prefix (path safety)", async () => {
    for (const [index, id] of ["../secret", "a/b", "..", "a b", "a.b"].entries()) {
      const read = await callTool("get_note", { id }, 630 + index);
      expect(expectToolErrorText(read).toLowerCase()).toMatch(/id/);

      const remove = await callTool("delete_note", { id }, 640 + index);
      expect(expectToolErrorText(remove).toLowerCase()).toMatch(/id/);
    }
  });

  it("rejects note text over the stored limit", async () => {
    const overLimit = await callTool("create_note", { text: "x".repeat(5001) }, 650);
    expect(expectToolErrorText(overLimit).toLowerCase()).toMatch(/text/i);

    const atLimit = await callTool("create_note", { text: "x".repeat(5000) }, 651);
    expect(expectToolResult(atLimit).isError).not.toBe(true);
  });
});
