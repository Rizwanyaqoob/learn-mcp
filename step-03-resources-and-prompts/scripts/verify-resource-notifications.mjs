import { spawn } from "node:child_process";
import { randomInt } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

const PORT = 19000 + randomInt(1000);
const INSPECTOR_PORT = PORT + 2000;
const BASE_URL = `http://127.0.0.1:${PORT}/mcp`;
const WRANGLER_BIN = "./node_modules/wrangler/bin/wrangler.js";
const PROTOCOL_VERSION = "2026-07-28";

function headers(method, toolName) {
  const h = {
    "accept": "application/json, text/event-stream",
    "content-type": "application/json",
    "mcp-protocol-version": PROTOCOL_VERSION,
    "mcp-method": method,
  };
  if (toolName) h["mcp-name"] = toolName;
  return h;
}

function withMeta(params) {
  return {
    ...params,
    _meta: {
      "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
      "io.modelcontextprotocol/clientCapabilities": {},
      "io.modelcontextprotocol/clientInfo": { name: "notification-verifier", version: "0.0.0" },
    },
  };
}

function listenBody(id) {
  return { jsonrpc: "2.0", id, method: "subscriptions/listen", params: withMeta({ notifications: { resourcesListChanged: true } }) };
}
function toolBody(id, name, args) {
  return { jsonrpc: "2.0", id, method: "tools/call", params: withMeta({ name, arguments: args }) };
}

async function waitForReady(child, timeoutMs = 60000) {
  let output = "";
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error(`wrangler dev not ready within ${timeoutMs}ms\n--- output ---\n${output}`)); }, timeoutMs);
    const onData = (chunk) => { output += String(chunk); if (output.includes(`http://127.0.0.1:${PORT}`) || output.includes("Ready on")) { cleanup(); resolve(output); } };
    const onExit = (code) => { cleanup(); reject(new Error(`wrangler dev exited early (code ${code})\n--- output ---\n${output}`)); };
    const cleanup = () => { clearTimeout(timer); child.stdout?.off("data", onData); child.stderr?.off("data", onData); child.off("exit", onExit); };
    child.stdout?.on("data", onData); child.stderr?.on("data", onData); child.on("exit", onExit);
  });
}

function createSseReader(response) {
  if (!response.body) throw new Error("SSE response has no body");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const events = [];
  const waiters = [];
  let pumpError = null;
  let closing = false;
  const pump = (async () => {
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
        let sep;
        while ((sep = buffer.indexOf("\n\n")) !== -1) {
          const block = buffer.slice(0, sep); buffer = buffer.slice(sep + 2);
          const dataLines = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart());
          if (dataLines.length === 0) continue;
          const data = dataLines.join("\n"); let payload; try { payload = JSON.parse(data); } catch { continue; }
          const evt = { data, payload }; events.push(evt); while (waiters.length > 0) waiters.shift()(evt);
        }
      }
    } catch (err) {
      if (!closing) pumpError = err;
    } finally { while (waiters.length > 0) waiters.shift()(null); }
  })();
  async function readUntil(predicate, timeoutMs, label) {
    const start = Date.now();
    while (true) {
      const idx = events.findIndex(predicate); if (idx !== -1) return events.splice(idx, 1)[0];
      const remaining = timeoutMs - (Date.now() - start);
      if (remaining <= 0) throw new Error(`Timed out waiting for ${label}. Seen: [${events.map((e)=>e.payload?.method??e.payload?.id??"?").join(", ")}]`);
      const next = await Promise.race([new Promise((resolve) => waiters.push(resolve)), delay(remaining).then(() => "timeout")]);
      if (next === "timeout") throw new Error(`Timed out waiting for ${label}. Seen: [${events.map((e)=>e.payload?.method??e.payload?.id??"?").join(", ")}]`);
      if (next === null) {
        if (pumpError) throw new Error(`SSE stream failed before ${label}: ${pumpError.message}. Seen: [${events.map((e)=>e.payload?.method??e.payload?.id??"?").join(", ")}]`);
        throw new Error(`SSE closed before ${label}. Seen: [${events.map((e)=>e.payload?.method??e.payload?.id??"?").join(", ")}]`);
      }
    }
  }
  async function expectNo(predicate, timeoutMs, label = "matching SSE event") {
    const start = Date.now();
    while (true) {
      const found = events.find(predicate);
      if (found) throw new Error(`Unexpected SSE event (${label}): ${found.data}`);
      const remaining = timeoutMs - (Date.now() - start);
      if (remaining <= 0) return;
      const next = await Promise.race([
        new Promise((resolve) => waiters.push(resolve)),
        delay(remaining).then(() => "timeout"),
      ]);
      if (next === "timeout") return;
      if (next === null) {
        if (pumpError) throw new Error(`SSE stream failed while checking absence of ${label}: ${pumpError.message}`);
        return;
      }
      if (predicate(next)) throw new Error(`Unexpected SSE event (${label}): ${next.data}`);
      // Unrelated event: continue until full timeout window elapses.
    }
  }
  return { readUntil, expectNo, close: async () => { closing = true; try { await reader.cancel(); } catch {} await pump; } };
}

async function callTool(name, args, id) {
  const response = await fetch(BASE_URL, { method: "POST", headers: headers("tools/call", name), body: JSON.stringify(toolBody(id, name, args)) });
  const text = await response.text(); let payload; try { payload = JSON.parse(text); } catch { throw new Error(`Non-JSON tool response (${response.status}): ${text.slice(0, 500)}`); }
  return { status: response.status, payload, text };
}

async function openSubscription(requestId) {
  const response = await fetch(BASE_URL, { method: "POST", headers: headers("subscriptions/listen"), body: JSON.stringify(listenBody(requestId)) });
  if (!response.ok) throw new Error(`subscriptions/listen failed: ${response.status} ${await response.text()}`);
  const sse = createSseReader(response);
  const ack = await sse.readUntil((e) => e.payload?.method === "notifications/subscriptions/acknowledged", 5000, "subscriptions/acknowledged");
  const ackParams = ack.payload?.params ?? {};
  const honors = ackParams.result?.honors ?? ackParams.notifications ?? {};
  if (!honors.resourcesListChanged) throw new Error(`Ack missing resourcesListChanged honor: ${ack.data}`);
  const subscriptionId = ackParams.result?._meta?.["io.modelcontextprotocol/subscriptionId"] ?? ackParams._meta?.["io.modelcontextprotocol/subscriptionId"];
  return { sse, subscriptionId };
}

async function assertNotificationAfter(sse, label, action, expectedSubscriptionId) {
  const result = await action();
  const evt = await sse.readUntil((e) => e.payload?.method === "notifications/resources/list_changed", 5000, `resources/list_changed after ${label}`);
  const subId = evt.payload?.params?._meta?.["io.modelcontextprotocol/subscriptionId"];
  if (expectedSubscriptionId !== undefined && subId !== expectedSubscriptionId) throw new Error(`Subscription id mismatch for ${label}: expected ${String(expectedSubscriptionId)} got ${String(subId)}`);
  return { result, evt, subId };
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  try { child.kill(); } catch {}
  const exited = await Promise.race([once(child, "exit").then(() => true), delay(3000).then(() => false)]);
  if (!exited && process.platform === "win32") { try { const killer = spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" }); await Promise.race([once(killer, "exit"), delay(3000)]); } catch {} }
  await Promise.race([once(child, "exit"), delay(3000)]);
}

async function main() {
  const child = spawn(process.execPath, [WRANGLER_BIN, "dev", "--ip", "127.0.0.1", "--port", String(PORT), "--inspector-port", String(INSPECTOR_PORT), "--local-protocol", "http"], {
    cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_SEND_METRICS: "false", BROWSER: "none" },
  });
  let childOutput = ""; child.stdout?.on("data", (c) => { childOutput += String(c); }); child.stderr?.on("data", (c) => { childOutput += String(c); });
  try {
    await waitForReady(child);
    console.log(`wrangler dev ready on ${BASE_URL}`);

    // Case 1: create_note emits resources/list_changed
    {
      const { sse, subscriptionId } = await openSubscription(900);
      try {
        const { result } = await assertNotificationAfter(sse, "create_note", () => callTool("create_note", { text: "SSE test note" }, 2), subscriptionId);
        if (result.payload?.result?.isError) throw new Error(`create_note failed: ${JSON.stringify(result.payload)}`);
        const sc = result.payload?.result?.structuredContent;
        const note = sc?.note ?? sc;
        if ((sc?.status && sc.status !== "created") || !note?.id) throw new Error(`Unexpected create_note result: ${JSON.stringify(sc)}`);
        console.log(`PASS create_note -> resources/list_changed (subscription ${String(subscriptionId)})`);
        globalThis.__createdNoteId = note.id;
      } finally { await sse.close(); }
    }

    // Case 2: delete_note(existing) emits resources/list_changed
    {
      const { sse, subscriptionId } = await openSubscription(901);
      try {
        const noteId = globalThis.__createdNoteId;
        const { result } = await assertNotificationAfter(sse, "delete_note", () => callTool("delete_note", { id: noteId }, 3), subscriptionId);
        if (result.payload?.result?.isError) throw new Error(`delete_note failed: ${JSON.stringify(result.payload)}`);
        const sc = result.payload?.result?.structuredContent;
        const deleted = sc?.note ?? sc;
        if ((sc?.status && sc.status !== "deleted") || deleted?.id !== noteId) throw new Error(`Unexpected delete_note result: ${JSON.stringify(sc)}`);
        console.log(`PASS delete_note(existing) -> resources/list_changed (subscription ${String(subscriptionId)})`);
      } finally { await sse.close(); }
    }

    // Case 3: failed delete does NOT emit resources/list_changed
    {
      const { sse } = await openSubscription(902);
      try {
        const result = await callTool("delete_note", { id: "01J00000000000000000000000" }, 4);
        const sc = result.payload?.result?.structuredContent;
        if (!result.payload?.result?.isError || (sc?.status && sc.status !== "not_found")) throw new Error(`Expected not_found error, got: ${JSON.stringify(result.payload)}`);
        await sse.expectNo((e) => e.payload?.method === "notifications/resources/list_changed", 1000);
        console.log("PASS delete_note(missing) -> no resources/list_changed");
      } finally { await sse.close(); }
    }

    console.log("All real-HTTP notification checks passed.");
  } catch (error) {
    console.error("FAILED:", error instanceof Error ? error.message : String(error));
    console.error("--- wrangler output (tail) ---");
    console.error(childOutput.slice(-4000));
    process.exitCode = 1;
  } finally { await stopChild(child); }
}

main().catch((error) => { console.error(error); process.exit(1); });
