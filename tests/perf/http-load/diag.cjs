// Server preload for stall hunting. Logs, once a second, the event loop delay,
// process memory and host memory pressure; logs every synchronous call that takes
// longer than DIAG_SLOW_MS: fs calls, node:sqlite exec and statement steps, and GC pauses.
const fs = require("node:fs");
const { monitorEventLoopDelay, PerformanceObserver, constants } = require("node:perf_hooks");

const OUT = process.env.DIAG_LOG || "/tmp/9router-diag.log";
const SLOW_MS = Number(process.env.DIAG_SLOW_MS || 20);
const fd = fs.openSync(OUT, "a");
const raw = { read: fs.readSync, open: fs.openSync, close: fs.closeSync, write: fs.writeSync };

function emit(obj) {
  raw.write(fd, JSON.stringify({ t: new Date().toISOString(), ...obj }) + "\n");
}
function caller() {
  return new Error().stack.split("\n").slice(3, 8).map((l) => l.trim()).join(" <- ");
}
function timed(name, label, fn) {
  return function (...args) {
    const t0 = performance.now();
    try { return fn.apply(this, args); }
    finally {
      const ms = performance.now() - t0;
      if (ms >= SLOW_MS) emit({ ev: "slow", kind: name, label: typeof label === "function" ? label(args) : label, ms: Math.round(ms), stack: caller() });
    }
  };
}

for (const name of ["readFileSync", "writeFileSync", "renameSync", "statSync", "existsSync", "readdirSync", "mkdirSync", "copyFileSync", "appendFileSync", "rmSync", "unlinkSync"]) {
  if (typeof fs[name] === "function") fs[name] = timed("fs", name, fs[name]);
}

try {
  const sqlite = require("node:sqlite");
  const first = (a) => (typeof a[0] === "string" ? a[0].slice(0, 80) : "");
  if (sqlite.DatabaseSync) sqlite.DatabaseSync.prototype.exec = timed("sqlite.exec", first, sqlite.DatabaseSync.prototype.exec);
  for (const m of ["run", "get", "all"]) {
    if (sqlite.StatementSync && sqlite.StatementSync.prototype[m]) sqlite.StatementSync.prototype[m] = timed(`sqlite.${m}`, "", sqlite.StatementSync.prototype[m]);
  }
} catch {}

try {
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e.duration >= SLOW_MS) emit({ ev: "gc", kind: e.detail?.kind ?? e.kind, ms: Math.round(e.duration), flags: e.detail?.flags ?? e.flags });
    }
  }).observe({ entryTypes: ["gc"] });
} catch {}

function readProc(file) {
  try { const f = raw.open(file, "r"); const b = Buffer.alloc(8192); const n = raw.read(f, b, 0, 8192, 0); raw.close(f); return b.toString("utf8", 0, n); } catch { return ""; }
}
function hostMemory() {
  const info = readProc("/proc/meminfo");
  const num = (key) => Number((info.match(new RegExp(`^${key}:\\s+(\\d+) kB`, "m")) || [])[1] || 0);
  const press = readProc("/proc/pressure/memory").match(/^some avg10=([\d.]+)/m);
  return { availGb: Math.round((num("MemAvailable") / 1048576) * 10) / 10, swapFreeMb: Math.round(num("SwapFree") / 1024), memPressure: press ? Number(press[1]) : null };
}

const hist = monitorEventLoopDelay({ resolution: 10 });
hist.enable();
setInterval(() => {
  const m = process.memoryUsage();
  emit({ ev: "sec", elP50: Math.round(hist.percentile(50) / 1e6), elP99: Math.round(hist.percentile(99) / 1e6), elMax: Math.round(hist.max / 1e6), rssMb: Math.round(m.rss / 1048576), heapMb: Math.round(m.heapUsed / 1048576), ...hostMemory() });
  hist.reset();
}, 1000).unref();
