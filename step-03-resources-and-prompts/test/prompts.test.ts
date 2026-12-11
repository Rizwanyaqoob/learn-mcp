import { describe, expect, it } from "vitest";

import { callTool, promptsGet, promptsList, resourcesList, toolsList } from "./mcp-test-utils";

type PromptArgument = {
  name?: string;
  description?: string;
  required?: boolean;
};

type PromptDescriptor = {
  name: string;
  description?: string;
  arguments?: PromptArgument[];
};

type PromptsListResult = {
  prompts?: PromptDescriptor[];
};

type PromptMessage = {
  role?: string;
  content?: { type?: string; text?: string } | Array<{ type?: string; text?: string }>;
};

type PromptsGetResult = {
  description?: string;
  messages?: PromptMessage[];
};

function expectProtocolError(message: unknown, expected: { code: number; messageIncludes: string[] }) {
  const err = message as { result?: unknown; error?: { code?: number; message?: string; data?: unknown } };
  expect(err.result).toBeUndefined();
  expect(err.error).toBeDefined();
  expect(err.error?.code).toBe(expected.code);
  for (const part of expected.messageIncludes) {
    expect(err.error?.message ?? "").toContain(part);
  }
  const serialized = JSON.stringify(err.error);
  expect(serialized).not.toMatch(/stack|TypeError|ReferenceError|cloudflare:workers|D1|KV|SQL/i);
  return err.error as { code: number; message: string; data?: unknown };
}

function messageText(result: PromptsGetResult): string {
  const parts: string[] = [];
  for (const message of result.messages ?? []) {
    const content = message.content;
    if (Array.isArray(content)) {
      for (const block of content) {
        if (block?.type === "text" && typeof block.text === "string") parts.push(block.text);
      }
    } else if (content?.type === "text" && typeof content.text === "string") {
      parts.push(content.text);
    }
  }
  return parts.join("\n");
}

describe("MCP prompts (summarize_notes)", () => {
  it("lists summarize_notes with description and optional tag argument metadata", async () => {
    const response = await promptsList(300);
    expect(response.error).toBeUndefined();

    const result = response.result as PromptsListResult;
    const prompt = (result.prompts ?? []).find((entry) => entry.name === "summarize_notes");
    expect(prompt).toBeDefined();
    expect(prompt?.description ?? "").toMatch(/summar/i);
    expect(prompt?.description ?? "").toMatch(/note/i);

    const args = prompt?.arguments ?? [];
    expect(args).toHaveLength(1);
    expect(args[0]).toMatchObject({ name: "tag", required: false });
    expect(args[0]?.description ?? "").toMatch(/focus|topic|hint|tag/i);
  });

  it("returns prompt messages without arguments that instruct using existing notes tools/resources", async () => {
    const response = await promptsGet("summarize_notes", undefined, 301);
    expect(response.error).toBeUndefined();

    const result = response.result as PromptsGetResult;
    expect(result.description ?? "").toMatch(/summar/i);
    expect(Array.isArray(result.messages)).toBe(true);
    expect(result.messages?.length ?? 0).toBeGreaterThan(0);

    const first = result.messages?.[0];
    expect(first?.role).toBe("user");
    expect((first?.content as { type?: string } | undefined)?.type).toBe("text");

    const text = messageText(result);
    expect(text).toMatch(/list_notes/);
    expect(text).toMatch(/get_note/);
    expect(text).toMatch(/resources\/list|note:\/\//i);
    expect(text).toMatch(/do not invent|only information|missing/i);
    expect(text).not.toMatch(/filtered them by tag|already tagged/i);
  });

  it("includes a valid tag as a focus hint (not a storage filter)", async () => {
    const response = await promptsGet("summarize_notes", { tag: "Karachi" }, 302);
    expect(response.error).toBeUndefined();

    const text = messageText(response.result as PromptsGetResult);
    expect(text).toContain("Karachi");
    expect(text).toMatch(/focus|relevant/i);
    expect(text).toMatch(/not tagged|not filtered|hint/i);
    expect(text).toMatch(/list_notes/);
    expect(text).toMatch(/get_note/);
  });

  it("rejects invalid tag type with MCP protocol validation error", async () => {
    const response = await promptsGet("summarize_notes", { tag: 123 as unknown as string }, 303);
    const error = expectProtocolError(response, { code: -32603, messageIncludes: ["tag"] });
    expect(error.message).toMatch(/invalid_type|expected string/i);
  });

  it("rejects empty and whitespace-only tags per schema", async () => {
    const empty = await promptsGet("summarize_notes", { tag: "" }, 304);
    const emptyError = expectProtocolError(empty, { code: -32602, messageIncludes: ["tag"] });
    expect(emptyError.message).toMatch(/Invalid arguments for prompt summarize_notes|Too small|>=1/i);

    const whitespace = await promptsGet("summarize_notes", { tag: "   " }, 305);
    const whitespaceError = expectProtocolError(whitespace, { code: -32602, messageIncludes: ["tag"] });
    expect(whitespaceError.message).toMatch(/Invalid arguments for prompt summarize_notes|Too small|>=1/i);
  });

  it("rejects overly long tag values per schema", async () => {
    const response = await promptsGet("summarize_notes", { tag: "x".repeat(65) }, 306);
    const error = expectProtocolError(response, { code: -32602, messageIncludes: ["tag"] });
    expect(error.message).toMatch(/Invalid arguments for prompt summarize_notes|Too big|<=64/i);
  });

  it("returns a proper MCP error for an unknown prompt name", async () => {
    const response = await promptsGet("does_not_exist", undefined, 307);
    const error = expectProtocolError(response, { code: -32602, messageIncludes: ["does_not_exist"] });
    expect(error.message).toMatch(/prompt|not found|unknown/i);
  });

  it("returns a protocol-level error for malformed prompts/get arguments", async () => {
    const response = await promptsGet("summarize_notes", "not-an-object" as unknown as Record<string, unknown>, 308);
    const error = expectProtocolError(response, { code: -32603, messageIncludes: ["arguments"] });
    expect(error.message).toMatch(/invalid_type|expected record|arguments/i);
  });

  it("keeps existing tools and resources available after prompt registration", async () => {
    const tools = await toolsList(309);
    expect(tools.error).toBeUndefined();
    const names = ((tools.result as { tools?: Array<{ name: string }> }).tools ?? []).map((t) => t.name).sort();
    expect(names).toEqual(["create_note", "delete_note", "get_note", "list_notes"]);

    const created = await callTool("create_note", { text: "prompt regression note" }, 310);
    expect(created.error).toBeUndefined();
    const createdResult = created.result as { isError?: boolean; structuredContent?: { id?: string } };
    expect(createdResult.isError).not.toBe(true);
    const noteId = createdResult.structuredContent?.id;
    expect(typeof noteId).toBe("string");

    const resources = await resourcesList(311);
    expect(resources.error).toBeUndefined();
    const uris = ((resources.result as { resources?: Array<{ uri: string }> }).resources ?? []).map((r) => r.uri);
    expect(uris).toContain(`note://${noteId}`);
  });
});
