// Diagnostic preload: logs slow synchronous fs calls, event-loop delay and page faults.
const fs = require("node:fs");
const { monitorEventLoopDelay } = require("node:perf_hooks");
const OUT = process.env.DIAG_LOG || "/tmp/opencode/load/diag.log";
const fd = fs.openSync(OUT, "a");
const rawRead = fs.readSync;
const rawOpen = fs.openSync;
const rawClose = fs.closeSync;
const rawWrite = fs.writeSync;
function emit(obj) {
  rawWrite(fd, JSON.stringify({ t: new Date().toISOString(), ...obj }) + "\n");
}
const SLOW_MS = Number(process.env.DIAG_SLOW_MS || 20);
for (const name of ["readFileSync", "writeFileSync", "renameSync", "statSync", "existsSync", "readdirSync", "mkdirSync", "copyFileSync", "appendFileSync", "rmSync", "unlinkSync"]) {
  const orig = fs[name];
  if (typeof orig !== "function") continue;
  fs[name] = function (...args) {
    const t0 = performance.now();
    try { return orig.apply(this, args); }
    finally {
      const ms = performance.now() - t0;
      if (ms >= SLOW_MS) {
        const stack = new Error().stack.split("\n").slice(2, 6).map((l) => l.trim()).join(" <- ");
        emit({ ev: "slowfs", fn: name, ms: Math.round(ms), file: String(args[0]).slice(0, 120), stack });
      }
    }
  };
}
const hist = monitorEventLoopDelay({ resolution: 10 });
hist.enable();
function faults() {
  try {
    const f = rawOpen("/proc/self/stat", "r");
    const buf = Buffer.alloc(4096);
    rawRead(f, buf, 0, 4096, 0);
    rawClose(f);
    const s = buf.toString();
    const rest = s.slice(s.lastIndexOf(")") + 2).split(" ");
    return { minflt: +rest[5], majflt: +rest[6] };
  } catch { return null; }
}
let last = faults();
setInterval(() => {
  const cur = faults();
  const m = process.memoryUsage();
  emit({ ev: "sec", elP50: Math.round(hist.percentile(50) / 1e6), elP99: Math.round(hist.percentile(99) / 1e6), elMax: Math.round(hist.max / 1e6), rssMb: Math.round(m.rss / 1048576), heapMb: Math.round(m.heapUsed / 1048576), extMb: Math.round(m.external / 1048576), majflt: cur && last ? cur.majflt - last.majflt : null });
  last = cur;
  hist.reset();
}, 1000).unref();
process.on("SIGTERM", () => { emit({ ev: "sigterm" }); process.exit(0); });
