import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

let tempDir;
let db;

beforeEach(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "9router-usage-"));
  vi.stubEnv("DATA_DIR", tempDir);
  vi.stubGlobal("_dbAdapter", undefined);
  vi.stubGlobal("_recentRing", undefined);
  vi.stubGlobal("_usageWriteQueue", undefined);
  vi.resetModules();
  db = await import("@/lib/db/index.js");
  await db.initDb();
});

afterEach(async () => {
  const usageRepo = await import("@/lib/db/repos/usageRepo.js");
  await usageRepo.flushUsage();
  global._dbAdapter?.instance?.close?.();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function entry(i) {
  return {
    provider: "openai", model: "gpt-4", connectionId: "c1", apiKey: "sk-test-key",
    endpoint: "/v1/chat/completions", status: "ok",
    timestamp: new Date(Date.now() - i).toISOString(),
    tokens: { prompt_tokens: 10 + i, completion_tokens: 5 },
  };
}

describe("usage write batching", () => {
  it("queues writes and makes them visible to a reader", async () => {
    for (let i = 0; i < 20; i++) await db.saveRequestUsage(entry(i));
    const stats = await db.getUsageStats("24h");
    expect(stats.byProvider.openai.requests).toBe(20);
  });

  it("flushes a batch of 100 in one go without losing rows", async () => {
    const N = 250;
    await Promise.all(Array.from({ length: N }, (_, i) => db.saveRequestUsage(entry(i + 1))));
    const history = await db.getUsageHistory({});
    expect(history).toHaveLength(N);
  });

  it("counts lifetime requests once per saved entry", async () => {
    for (let i = 0; i < 5; i++) await db.saveRequestUsage(entry(i));
    await db.getUsageStats("24h");
    const { getMeta } = await import("@/lib/db/helpers/metaStore.js");
    expect(await getMeta("totalRequestsLifetime")).toBe("5");
  });
});
