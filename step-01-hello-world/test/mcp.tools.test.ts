import { describe, expect, it } from "vitest";
import { callTool, expectToolResult, resultToolText, toolsList, type JsonRpcResponse } from "./mcp-test-utils";

function expectToolErrorText(message: JsonRpcResponse): string {
  if (message.error) {
    return message.error.message;
  }
  const result = expectToolResult(message);
  expect(result.isError).toBe(true);
  return resultToolText(result);
}

describe("MCP tools", () => {
  it("lists greet and get_time with schemas", async () => {
    const response = await toolsList(100);
    expect(response.error).toBeUndefined();

    const result = response.result as {
      tools?: Array<{ name: string; description?: string; inputSchema?: { properties?: Record<string, unknown> } }>;
    };
    const tools = result.tools ?? [];
    const names = tools.map((tool) => tool.name).sort();

    expect(names).toEqual(["get_time", "greet"]);

    const greet = tools.find((tool) => tool.name === "greet");
    expect(greet?.description ?? "").toMatch(/greet/i);
    expect(greet?.inputSchema?.properties).toHaveProperty("name");

    const getTime = tools.find((tool) => tool.name === "get_time");
    expect(getTime?.description ?? "").toMatch(/time/i);
    expect(getTime?.inputSchema?.properties).toHaveProperty("timezone");
  });

  it("calls greet through MCP tools/call and returns text + structuredContent", async () => {
    const message = await callTool("greet", { name: "Quratulain" }, 101);
    const result = expectToolResult(message);

    expect(result.isError).not.toBe(true);
    expect(resultToolText(result)).toContain("Quratulain");
    expect(result.structuredContent).toMatchObject({
      greeting: expect.stringContaining("Quratulain"),
      name: "Quratulain",
    });
  });

  it("rejects greet when name is missing", async () => {
    const message = await callTool("greet", {}, 102);
    const text = expectToolErrorText(message);
    expect(text.toLowerCase()).toMatch(/name/);
  });

  it("rejects greet when name is empty", async () => {
    const message = await callTool("greet", { name: "" }, 103);
    const text = expectToolErrorText(message);
    expect(text.toLowerCase()).toMatch(/name/);
  });

  it("rejects greet when name is whitespace-only", async () => {
    const message = await callTool("greet", { name: "   " }, 104);
    const text = expectToolErrorText(message);
    expect(text.toLowerCase()).toMatch(/name/);
  });

  it("accepts greet when name is exactly 100 characters", async () => {
    const name = "a".repeat(100);
    const message = await callTool("greet", { name }, 105);
    const result = expectToolResult(message);

    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({ name });
    expect(resultToolText(result)).toContain(name);
  });

  it("rejects greet when name is over 100 characters", async () => {
    const name = "a".repeat(101);
    const message = await callTool("greet", { name }, 106);
    const text = expectToolErrorText(message);
    expect(text.toLowerCase()).toMatch(/100|name/);
  });

  it("calls get_time with no timezone and defaults to UTC", async () => {
    const message = await callTool("get_time", {}, 107);
    const result = expectToolResult(message);

    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({
      timezone: "UTC",
      iso: expect.any(String),
      formatted: expect.any(String),
    });

    const structured = result.structuredContent as { iso: string; timezone: string; formatted: string };
    expect(new Date(structured.iso).toISOString()).toBe(structured.iso);
    expect(resultToolText(result)).toContain("UTC");
    expect(resultToolText(result)).toContain(structured.iso);
  });

  it("calls get_time with a valid IANA timezone", async () => {
    const message = await callTool("get_time", { timezone: "America/New_York" }, 108);
    const result = expectToolResult(message);

    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({
      timezone: "America/New_York",
      iso: expect.any(String),
      formatted: expect.any(String),
    });
    expect(resultToolText(result)).toContain("America/New_York");
  });

  it("returns a safe error for invalid timezone", async () => {
    const message = await callTool("get_time", { timezone: "Mars/Olympus" }, 109);
    const text = expectToolErrorText(message);

    expect(text).toMatch(/invalid timezone/i);
    expect(text).not.toMatch(/RangeError|stack|TypeError/i);
  });

  it("rejects get_time when timezone is empty", async () => {
    const message = await callTool("get_time", { timezone: "" }, 110);
    const text = expectToolErrorText(message);
    expect(text.toLowerCase()).toMatch(/timezone/);
  });

  it("rejects get_time when timezone is whitespace-only", async () => {
    const message = await callTool("get_time", { timezone: "   " }, 111);
    const text = expectToolErrorText(message);
    expect(text.toLowerCase()).toMatch(/timezone/);
  });

  it("accepts get_time when timezone is exactly 100 characters and valid check path runs", async () => {
    const timezone = "A".repeat(100);
    const message = await callTool("get_time", { timezone }, 112);
    const text = expectToolErrorText(message);

    // A 100-char timezone is schema-valid but not a real IANA zone; the server must return a safe tool error.
    expect(text).toMatch(/invalid timezone/i);
  });

  it("rejects get_time when timezone is over 100 characters", async () => {
    const timezone = "A".repeat(101);
    const message = await callTool("get_time", { timezone }, 113);
    const text = expectToolErrorText(message);
    expect(text.toLowerCase()).toMatch(/100|timezone/);
  });
});
