import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:test";
import {
  callTool,
  clearStoredNotes,
  expectToolResult,
  putStoredNote,
  resourcesList,
  resourcesRead,
  resultToolText,
  toolsList,
} from "./mcp-test-utils";

type ResourceDescriptor = {
  uri: string;
  name?: string;
  description?: string;
  mimeType?: string;
};

type ResourcesListResult = {
  resources?: ResourceDescriptor[];
};

type ReadResourceResult = {
  contents?: Array<{ uri?: string; mimeType?: string; text?: string }>;
};

describe("MCP resources (notes)", () => {
  beforeEach(async () => {
    await clearStoredNotes();
  });

  it("returns an empty resource list when there are no notes", async () => {
    const message = await resourcesList(200);
    expect(message.error).toBeUndefined();

    const result = message.result as ResourcesListResult;
    expect(result.resources).toEqual([]);
  });

  it("lists an existing note as a note:// resource descriptor (no note body)", async () => {
    await putStoredNote("note-1", "Called Ali at Karachi Foods", "2026-01-02T00:00:00.000Z");

    const message = await resourcesList(201);
    expect(message.error).toBeUndefined();

    const result = message.result as ResourcesListResult;
    const resources = result.resources ?? [];
    expect(resources).toHaveLength(1);
    expect(resources[0]).toMatchObject({
      uri: "note://note-1",
      name: "Note note-1",
      mimeType: "text/plain",
    });
    expect(resources[0]?.description).toContain("2026-01-02T00:00:00.000Z");
    expect(resources[0]?.description).not.toContain("Called Ali");
    expect(JSON.stringify(resources[0])).not.toContain("Called Ali at Karachi Foods");
  });

  it("lists notes across KV pages without duplicates or note bodies", async () => {
    const total = 120; // > KV list page limit used by server (100)
    const ids: string[] = [];
    for (let i = 0; i < total; i += 1) {
      const id = `note-${String(i).padStart(3, "0")}`;
      ids.push(id);
      await putStoredNote(id, `SECRET_BODY_${id}`, `2026-01-04T00:00:${String(i % 60).padStart(2, "0")}.000Z`);
    }

    const message = await resourcesList(2011);
    expect(message.error).toBeUndefined();

    const result = message.result as ResourcesListResult;
    const resources = result.resources ?? [];
    expect(resources).toHaveLength(total);

    const uris = resources.map((resource) => resource.uri);
    expect(new Set(uris).size).toBe(total);
    expect(uris.slice().sort()).toEqual(ids.map((id) => `note://${id}`).sort());

    for (const resource of resources) {
      expect(resource.uri).toMatch(/^note:\/\/note-\d{3}$/);
      expect(resource.mimeType).toBe("text/plain");
      expect(resource.name).toMatch(/^Note note-\d{3}$/);
      expect(typeof resource.description).toBe("string");
      expect(JSON.stringify(resource)).not.toContain("SECRET_BODY_");
      expect("text" in (resource as Record<string, unknown>)).toBe(false);
    }
  });

  it("reads an existing note resource as full text/plain content", async () => {
    const text = "Full note body\nwith lines";
    await putStoredNote("note-2", text, "2026-01-03T00:00:00.000Z");

    const message = await resourcesRead("note://note-2", 202);
    expect(message.error).toBeUndefined();

    const result = message.result as ReadResourceResult;
    expect(result.contents).toHaveLength(1);
    expect(result.contents?.[0]).toMatchObject({
      uri: "note://note-2",
      mimeType: "text/plain",
      text,
    });
  });

  it("returns a clear error for an invalid resource id", async () => {
    const message = await resourcesRead("note://bad%20id", 203);
    expect(message.result).toBeUndefined();
    expect(message.error).toBeDefined();
    expect(message.error?.message ?? "").toMatch(/invalid note resource id/i);
    expect(message.error?.message ?? "").not.toMatch(/stack|TypeError|D1|KV|SQL/i);
  });

  it("returns a clear error for a nonexistent note resource", async () => {
    const message = await resourcesRead("note://missing-note", 204);
    expect(message.result).toBeUndefined();
    expect(message.error).toBeDefined();
    expect(message.error?.message ?? "").toMatch(/not found|missing-note/i);
    expect(message.error?.message ?? "").not.toMatch(/stack|TypeError|D1|KV|SQL/i);
  });

  it("returns a safe error for malformed stored note data", async () => {
    await env.NOTES.put("note:broken-note", "{not-json");

    const message = await resourcesRead("note://broken-note", 2041);
    expect(message.result).toBeUndefined();
    expect(message.error).toBeDefined();
    expect(message.error?.message ?? "").toMatch(/not found|broken-note/i);
    expect(message.error?.message ?? "").not.toMatch(/stack|SyntaxError|TypeError|D1|KV|SQL|Unexpected token/i);
  });

  it("keeps existing tool behavior working after resource registration", async () => {
    const listedTools = await toolsList(205);
    const names = ((listedTools.result as { tools?: Array<{ name: string }> }).tools ?? [])
      .map((tool) => tool.name)
      .sort();
    expect(names).toEqual(["create_note", "delete_note", "get_note", "list_notes"]);

    const created = expectToolResult(await callTool("create_note", { text: "hello from tools" }, 206));
    const createdId = (created.structuredContent as { id: string }).id;
    expect(createdId).toMatch(/[A-Za-z0-9_-]+/);

    const read = expectToolResult(await callTool("get_note", { id: createdId }, 207));
    expect(resultToolText(read)).toContain("hello from tools");
  });
});
