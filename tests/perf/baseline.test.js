import { describe, it, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "9r-baseline-"));
process.env.DATA_DIR = dataDir;

let db;
let modelService;
let capabilities;
let comboRepo;
let nodesRepo;
let settingsRepo;
let aliasRepo;

function stats(samples) {
  const s = [...samples].sort((a, b) => a - b);
  const pick = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  const sum = s.reduce((a, b) => a + b, 0);
  return { n: s.length, p50: pick(0.5), p95: pick(0.95), p99: pick(0.99), mean: sum / s.length };
}

async function bench(fn, n = 200) {
  for (let i = 0; i < 10; i++) await fn(i);
  const samples = [];
  for (let i = 0; i < n; i++) {
    const t = performance.now();
    await fn(i);
    samples.push(performance.now() - t);
  }
  return stats(samples);
}

beforeAll(async () => {
  db = await import("@/lib/db/index.js");
  await db.initDb();
  modelService = await import("@/sse/services/model.js");
  capabilities = await import("open-sse/providers/capabilities.js");
  comboRepo = await import("@/lib/db/repos/combosRepo.js");
  nodesRepo = await import("@/lib/db/repos/nodesRepo.js");
  settingsRepo = await import("@/lib/db/repos/settingsRepo.js");
  aliasRepo = await import("@/lib/db/repos/aliasRepo.js");
  await comboRepo.createCombo({ name: "bench-combo", models: ["openai/gpt-4o", "claude/claude-sonnet-4-5"] });
  await nodesRepo.createProviderNode({ type: "openai-compatible", name: "n1", prefix: "mynode", baseUrl: "https://example.com" });
  await aliasRepo.setModelAlias("bench-alias", "openai/gpt-4o");
}, 120000);

afterAll(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("baseline microbench", () => {
  it("reports baseline timings", async () => {
    const out = {};
    out.settings = await bench(() => settingsRepo.getSettings());
    out.modelInfoProviderModel = await bench(() => modelService.getModelInfo("openai/gpt-4o"), 100);
    out.modelInfoCustomNode = await bench(() => modelService.getModelInfo("mynode/foo"), 100);
    out.modelInfoAlias = await bench(() => modelService.getModelInfo("bench-alias"), 100);
    out.comboModelsHit = await bench(() => modelService.getComboModels("bench-combo"), 100);
    out.comboModelsMiss = await bench(() => modelService.getComboModels("no-such-combo"), 100);
    out.getComboByName = await bench(() => comboRepo.getComboByName("bench-combo"), 100);
    out.providerNodes = await bench(() => nodesRepo.getProviderNodes({ type: "openai-compatible" }), 100);
    out.capabilities = await bench(() => capabilities.getCapabilitiesForModel("openai", "gpt-4o"), 100);
    const pm = await import("open-sse/config/providerModels.js");
    out.modelTargetFormat = await bench(() => pm.getModelTargetFormat("openai", "gpt-4o"), 500);
    out.modelSupportedFormats = await bench(() => pm.getModelSupportedFormats("openai", "gpt-4o"), 500);
    out.modelUpstreamId = await bench(() => pm.getModelUpstreamId("openai", "gpt-4o"), 500);
    out.findModelName = await bench(() => pm.findModelName("openai", "gpt-4o"), 500);
    console.log("BASELINE_MICROBENCH " + JSON.stringify(out));
  });
});
