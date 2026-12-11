import { SELF, env } from "cloudflare:test";

export const MCP_ROUTE = "/mcp";
export const PROTOCOL_VERSION = "2026-07-28";

type JsonRpcId = number;

export type JsonRpcResponse = {
  jsonrpc: "2.0";
  id?: JsonRpcId | string | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
};

export type ToolCallResult = {
  content?: Array<{ type: string; text?: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

export type McpHttpResult = {
  response: Response;
  bodyText: string;
  messages: JsonRpcResponse[];
};

function jsonRpcHeaders(): HeadersInit {
  return {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": PROTOCOL_VERSION,
  };
}

function withRequestMeta(params: Record<string, unknown>): Record<string, unknown> {
  return {
    ...params,
    _meta: {
      "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
      "io.modelcontextprotocol/clientCapabilities": {},
      "io.modelcontextprotocol/clientInfo": {
        name: "step-03-tests",
        version: "0.0.0",
      },
    },
  };
}

function parseSseMessages(bodyText: string): JsonRpcResponse[] {
  const messages: JsonRpcResponse[] = [];
  const blocks = bodyText.split(/\r?\n\r?\n/);

  for (const block of blocks) {
    const dataLines = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice("data:".length).trimStart());

    if (dataLines.length === 0) {
      continue;
    }

    const data = dataLines.join("\n").trim();
    if (!data || data === "[DONE]") {
      continue;
    }

    try {
      messages.push(JSON.parse(data) as JsonRpcResponse);
    } catch {
      // Ignore non-JSON SSE data frames.
    }
  }

  return messages;
}

function parseMcpMessages(response: Response, bodyText: string): JsonRpcResponse[] {
  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();

  if (contentType.includes("text/event-stream")) {
    return parseSseMessages(bodyText);
  }

  const trimmed = bodyText.trim();
  if (!trimmed) {
    return [];
  }

  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (Array.isArray(parsed)) {
      return parsed as JsonRpcResponse[];
    }
    return [parsed as JsonRpcResponse];
  } catch {
    // Some transports may emit SSE without the expected content-type.
    const sseMessages = parseSseMessages(bodyText);
    if (sseMessages.length > 0) {
      return sseMessages;
    }
    throw new Error(`Unable to parse MCP response (content-type: ${contentType || "<none>"}): ${bodyText}`);
  }
}

export async function mcpPost(body: unknown, extraHeaders: HeadersInit = {}): Promise<McpHttpResult> {
  const response = await SELF.fetch(`https://example.test${MCP_ROUTE}`, {
    method: "POST",
    headers: {
      ...jsonRpcHeaders(),
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });

  const bodyText = await response.text();
  const messages = parseMcpMessages(response, bodyText);
  return { response, bodyText, messages };
}

export function findMessageById(messages: JsonRpcResponse[], id: JsonRpcId): JsonRpcResponse | undefined {
  return messages.find((message) => message.id === id);
}

export async function mcpRequest(
  method: string,
  params: Record<string, unknown>,
  id: JsonRpcId,
  extraHeaders: HeadersInit = {},
): Promise<JsonRpcResponse> {
  const body = {
    jsonrpc: "2.0" as const,
    id,
    method,
    params: withRequestMeta(params),
  };

  const headers: HeadersInit = {
    "mcp-method": method,
    ...(method === "tools/call" && typeof params.name === "string" ? { "mcp-name": params.name } : {}),
    ...(method === "resources/read" && typeof params.uri === "string" ? { "mcp-name": params.uri } : {}),
    ...(method === "prompts/get" && typeof params.name === "string" ? { "mcp-name": params.name } : {}),
    ...extraHeaders,
  };

  const { response, bodyText, messages } = await mcpPost(body, headers);
  const message = findMessageById(messages, id);

  if (!message) {
    throw new Error(
      `No JSON-RPC message for id ${id} (status ${response.status}, content-type ${response.headers.get("content-type") ?? "<none>"}): ${bodyText}`,
    );
  }

  return message;
}

export async function toolsList(id = 1): Promise<JsonRpcResponse> {
  return mcpRequest("tools/list", {}, id);
}

export async function callTool(
  name: string,
  args: Record<string, unknown>,
  id: JsonRpcId,
  extraHeaders: HeadersInit = {},
): Promise<JsonRpcResponse> {
  return mcpRequest("tools/call", { name, arguments: args }, id, extraHeaders);
}

export async function resourcesList(id: JsonRpcId = 1): Promise<JsonRpcResponse> {
  return mcpRequest("resources/list", {}, id);
}

export async function resourcesRead(uri: string, id: JsonRpcId): Promise<JsonRpcResponse> {
  return mcpRequest("resources/read", { uri }, id);
}

export async function promptsList(id: JsonRpcId = 1): Promise<JsonRpcResponse> {
  return mcpRequest("prompts/list", {}, id);
}

export async function promptsGet(
  name: string,
  args: Record<string, unknown> | undefined,
  id: JsonRpcId,
): Promise<JsonRpcResponse> {
  const params: Record<string, unknown> = { name };
  if (args !== undefined) {
    params.arguments = args;
  }
  return mcpRequest("prompts/get", params, id);
}

export function resultToolText(result: ToolCallResult): string {
  const text = result.content?.find((part) => part.type === "text")?.text;
  if (typeof text !== "string") {
    throw new Error(`Expected text content in tool result: ${JSON.stringify(result)}`);
  }
  return text;
}

export function expectToolResult(message: JsonRpcResponse): ToolCallResult {
  if (message.error) {
    throw new Error(`Expected tool result but got JSON-RPC error: ${JSON.stringify(message.error)}`);
  }
  if (!message.result || typeof message.result !== "object") {
    throw new Error(`Expected tool result object: ${JSON.stringify(message)}`);
  }
  return message.result as ToolCallResult;
}

export const NOTES_KEY_PREFIX = "note:";

export async function putStoredNote(
  id: string,
  text: string,
  createdAt = "2026-01-01T00:00:00.000Z",
): Promise<void> {
  await env.NOTES.put(`${NOTES_KEY_PREFIX}${id}`, JSON.stringify({ id, text, createdAt }));
}

export async function clearStoredNotes(): Promise<void> {
  let cursor: string | undefined;
  do {
    const page = await env.NOTES.list({ prefix: NOTES_KEY_PREFIX, cursor });
    await Promise.all(page.keys.map((key) => env.NOTES.delete(key.name)));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor !== undefined);
}
