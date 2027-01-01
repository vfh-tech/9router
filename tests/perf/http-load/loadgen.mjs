// Open-loop HTTP load generator for /v1/chat/completions. Holds a fixed request rate
// and reports latency percentiles, errors, and optional server metrics.
import http from "node:http";
import fs from "node:fs";

const PORT = Number(process.env.TARGET_PORT || 3333);
const RATE = Number(process.env.RATE || 100);
const DURATION_S = Number(process.env.DURATION_S || 60);
const WARMUP_S = Number(process.env.WARMUP_S || 5);
const STREAM = process.env.STREAM !== "0";
const MAX_INFLIGHT = Number(process.env.MAX_INFLIGHT || 400);
const METRICS_PORT = Number(process.env.METRICS_PORT || 3321);
const KEY_FILE = process.env.KEY_FILE || "/tmp/opencode-load-key.txt";
const KEY = fs.readFileSync(KEY_FILE, "utf8").trim();
const agent = new http.Agent({ keepAlive: true, maxSockets: MAX_INFLIGHT });

const body = JSON.stringify({
  model: process.env.MODEL || "loadtest/gpt-4o-mini",
  stream: STREAM,
  messages: [{ role: "user", content: "hi" }],
});

function one() {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const req = http.request({
      host: "127.0.0.1", port: PORT, path: "/v1/chat/completions", method: "POST", agent,
      headers: {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(body),
        authorization: `Bearer ${KEY}`,
        accept: STREAM ? "text/event-stream" : "application/json",
      },
    }, (res) => {
      let bytes = 0;
      res.on("data", (c) => (bytes += c.length));
      res.on("end", () => resolve({ status: res.statusCode, ms: performance.now() - t0, bytes }));
    });
    req.on("error", () => resolve({ status: 0, ms: performance.now() - t0, bytes: 0 }));
    req.setTimeout(30000, () => { req.destroy(); resolve({ status: -1, ms: performance.now() - t0, bytes: 0 }); });
    req.end(body);
  });
}

async function run(rate, seconds, collect) {
  const total = Math.round(rate * seconds);
  const intervalMs = 1000 / rate;
  const pending = [];
  let inflight = 0;
  let sent = 0;
  const start = performance.now();
  while (sent < total) {
    const due = start + sent * intervalMs;
    const wait = due - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    while (inflight >= MAX_INFLIGHT) await new Promise((r) => setTimeout(r, 2));
    inflight++;
    const p = one().then((r) => { inflight--; if (collect) collect(r); return r; });
    pending.push(p);
    sent++;
  }
  await Promise.all(pending);
  return performance.now() - start;
}

function stats(samples) {
  const s = [...samples].sort((a, b) => a - b);
  if (!s.length) return { n: 0 };
  const pick = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, p50: Math.round(pick(0.5)), p95: Math.round(pick(0.95)), p99: Math.round(pick(0.99)), mean: Math.round(s.reduce((a, b) => a + b, 0) / s.length), max: Math.round(s[s.length - 1]) };
}

function scrape() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${METRICS_PORT}/metrics`, (res) => {
      let d = "";
      res.on("data", (c) => (d += c));
      res.on("end", () => { try { resolve(JSON.parse(d)); } catch { resolve(null); } });
    });
    req.on("error", () => resolve(null));
    req.setTimeout(2000, () => { req.destroy(); resolve(null); });
  });
}

await run(RATE, WARMUP_S, null);

const latencies = [];
const perSecond = [];
const secondStart = Date.now();
const slow = [];
let errors = 0, non200 = 0, bytes = 0, total = 0;
const metricsBefore = await scrape();
const wallMs = await run(RATE, DURATION_S, (r) => {
  total++;
  bytes += r.bytes;
  if (r.status !== 200) non200++;
  if (r.status === 0 || r.status === -1) errors++;
  latencies.push(r.ms);
  if (r.ms > 150) slow.push({ at: new Date().toISOString(), ms: Math.round(r.ms), status: r.status });
  (perSecond[Math.floor((Date.now() - secondStart) / 1000)] ||= []).push(r.ms);
});
const metricsAfter = await scrape();
const seconds = wallMs / 1000;
console.log(JSON.stringify({
  stream: STREAM, targetRate: RATE, durationS: DURATION_S, maxInflight: MAX_INFLIGHT,
  total, wallS: Math.round(seconds * 10) / 10, achievedRate: Math.round(total / seconds),
  errors, non200,
  latencyMs: stats(latencies),
  bytesPerSec: Math.round(bytes / seconds),
  metricsBefore, metricsAfter,
  slow: slow.slice(0, 40),
  perSecondP95: perSecond.map((b) => (b ? Math.round([...b].sort((x, y) => x - y)[Math.floor(b.length * 0.95)]) : 0)),
}));
agent.destroy();
