import { describe, it, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CONCURRENCY = Number(process.env.SEAT_CONCURRENCY || 20);
const REQUESTS = Number(process.env.SEAT_REQUESTS || 200);
const PROVIDERS = ["openai", "claude", "gemini"];

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "9r-seat-"));
process.env.DATA_DIR = dataDir;

let db;
let auth;
let chatCore;
let originalExecute;
let chatHandler;

const enc = new TextEncoder();
function sseResponse() {
  return new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(enc.encode('data: {"id":"x","choices":[{"index":0,"delta":{"role":"assistant"},"finish_reason":null}]}\n\n'));
        c.enqueue(enc.encode('data: {"id":"x","choices":[{"index":0,"delta":{"content":"ok"},"finish_reason":null}]}\n\n'));
        c.enqueue(enc.encode("data: [DONE]\n\n"));
        c.close();
      },
    }),
    { status: 200, headers: { "Content-Type": "text/event-stream" } },
  );
}

function stats(samples) {
  const s = [...samples].sort((a, b) => a - b);
  const pick = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  const sum = s.reduce((a, b) => a + b, 0);
  return {
    n: s.length,
    p50: Math.round(pick(0.5)),
    p95: Math.round(pick(0.95)),
    p99: Math.round(pick(0.99)),
    mean: Math.round(sum / s.length),
    max: Math.round(s[s.length - 1]),
  };
}

beforeAll(async () => {
  db = await import("@/lib/db/index.js");
  await db.initDb();
  await db.updateSettings({ requireApiKey: false, requireLogin: false });
  for (const provider of PROVIDERS) {
    await db.createProviderConnection({ provider, authType: "apikey", name: `${provider}-a`, apiKey: "k-a" });
    await db.createProviderConnection({ provider, authType: "apikey", name: `${provider}-b`, apiKey: "k-b" });
  }
  auth = await import("@/sse/services/auth.js");
  const execModule = await import("open-sse/executors/index.js");
  for (const provider of PROVIDERS) {
    const executor = execModule.getExecutor(provider);
    executor.execute = async () => (await new Promise((r) => setTimeout(r, 5)), {
      response: sseResponse(),
      url: "https://example.invalid/v1/chat/completions",
      headers: {},
      transformedBody: null,
    });
  }
  chatCore = await import("open-sse/handlers/chatCore.js");
  chatHandler = await import("@/sse/handlers/chat.js");
}, 120000);

afterAll(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
});

async function runBatch(tasks) {
  const latencies = [];
  let errors = 0;
  let non200 = 0;
  const started = performance.now();
  let next = 0;
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (true) {
      const i = next++;
      if (i >= tasks.length) return;
      const t0 = performance.now();
      try {
        const res = await tasks[i]();
        if (res?.status && res.status !== 200) non200++;
      } catch {
        errors++;
      }
      latencies.push(performance.now() - t0);
    }
  });
  await Promise.all(workers);
  const total = performance.now() - started;
  return {
    requests: tasks.length,
    concurrency: CONCURRENCY,
    wallMs: Math.round(total),
    throughput: Math.round((tasks.length / total) * 1000),
    errors,
    non200,
    latency: stats(latencies),
  };
}

describe("baseline seat pool", () => {
  it("measures credential selection under concurrency", async () => {
    const tasks = Array.from({ length: REQUESTS }, (_, i) => {
      const provider = PROVIDERS[i % PROVIDERS.length];
      return () => auth.getProviderCredentials(provider, new Set(), "gpt-4o");
    });
    const res = await runBatch(tasks);
    console.log("BASELINE_SEAT_SELECT " + JSON.stringify(res));
  }, 120000);

  it("measures full chat path under concurrency", async () => {
    const tasks = Array.from({ length: REQUESTS }, (_, i) => {
      const provider = PROVIDERS[i % PROVIDERS.length];
      return () => chatHandler.handleChat(new Request("http://localhost/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: `${provider}/gpt-4o`,
          stream: true,
          messages: [{ role: "user", content: "hi" }],
        }),
      }));
    });
    const res = await runBatch(tasks);
    console.log("BASELINE_CHAT " + JSON.stringify(res));
  }, 300000);
});
