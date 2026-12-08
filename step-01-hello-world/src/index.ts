import { createMcpHandler } from "agents/mcp/server";
import { McpServer } from "@modelcontextprotocol/server";
import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";

const greetInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "name is required")
    .max(100, "name must be 100 characters or fewer"),
});

const getTimeInputSchema = z.object({
  timezone: z
    .string()
    .trim()
    .min(1, "timezone must not be empty when provided")
    .max(100, "timezone must be 100 characters or fewer")
    .optional(),
});

function textResult(text: string, structuredContent: CallToolResult["structuredContent"]): CallToolResult {
  return {
    content: [{ type: "text", text }],
    structuredContent,
  };
}

function toolError(message: string): CallToolResult {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

function isValidTimeZone(timezone: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

function formatTime(isoTimestamp: string, timezone: string): string {
  const date = new Date(isoTimestamp);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    dateStyle: "full",
    timeStyle: "long",
  }).format(date);
}

function createServer(): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-01",
    version: "0.0.0",
  });

  server.registerTool(
    "greet",
    {
      description:
        "Return a friendly greeting for a person by name. Use when the user asks to greet someone or test the MCP server.",
      inputSchema: greetInputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ name }): Promise<CallToolResult> => {
      const greeting = `Hello, ${name}! Welcome to Stockroom's MCP server.`;
      return textResult(greeting, { greeting, name });
    },
  );

  server.registerTool(
    "get_time",
    {
      description:
        "Return the current time. Uses UTC by default, or a provided IANA timezone such as America/New_York.",
      inputSchema: getTimeInputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ timezone }): Promise<CallToolResult> => {
      const effectiveTimezone = timezone ?? "UTC";

      if (!isValidTimeZone(effectiveTimezone)) {
        return toolError(
          "Invalid timezone. Provide a valid IANA timezone name such as \"UTC\" or \"America/New_York\".",
        );
      }

      const isoTimestamp = new Date().toISOString();
      const formattedTime = formatTime(isoTimestamp, effectiveTimezone);
      const text = `Current time (${effectiveTimezone}): ${formattedTime} (${isoTimestamp})`;

      return textResult(text, {
        iso: isoTimestamp,
        timezone: effectiveTimezone,
        formatted: formattedTime,
      });
    },
  );

  return server;
}

const handler = createMcpHandler(() => createServer(), {
  route: "/mcp",
});

export default {
  fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    return handler(request, env, ctx);
  },
};
