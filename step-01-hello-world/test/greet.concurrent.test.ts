import { describe, expect, it } from "vitest";
import { callTool, expectToolResult, resultToolText } from "./mcp-test-utils";

describe("greet concurrency", () => {
  it("handles 20 concurrent real MCP tools/call requests without cross-request leakage", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `user-${String(i + 1).padStart(2, "0")}`);

    const messages = await Promise.all(
      names.map((name, index) => callTool("greet", { name }, 1000 + index)),
    );

    expect(messages).toHaveLength(20);

    messages.forEach((message, index) => {
      const expectedName = names[index];
      const result = expectToolResult(message);

      expect(result.isError).not.toBe(true);
      expect(result.structuredContent).toMatchObject({ name: expectedName });
      expect(resultToolText(result)).toContain(expectedName);

      for (const otherName of names) {
        if (otherName !== expectedName) {
          expect(result.structuredContent?.name).not.toBe(otherName);
          expect(resultToolText(result)).not.toContain(otherName);
        }
      }
    });

    const ids = messages.map((message) => message.id);
    expect(new Set(ids).size).toBe(20);
  });
});
