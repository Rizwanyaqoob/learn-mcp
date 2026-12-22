import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createServer } from "../src";
import type { Identity } from "../src";

export type TestConnection = {
  client: Client;
  close: () => Promise<void>;
};

export function testIdentity(overrides: Partial<Identity> = {}): Identity {
  return {
    userId: "user-a",
    orgId: "org-a",
    role: "admin",
    ...overrides,
  };
}

// Connect a real MCP client to the server in-process, so tools, resources and
// prompts run exactly as they do over HTTP without needing an OAuth token.
export async function connect(identity: Identity): Promise<TestConnection> {
  const server = createServer(identity);
  const client = new Client({ name: "step-04-tests", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);

  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

export function structured<T>(result: unknown): T {
  const value = (result as { structuredContent?: unknown }).structuredContent;
  if (value === undefined) {
    throw new Error(`Expected structured content: ${JSON.stringify(result)}`);
  }
  return value as T;
}
