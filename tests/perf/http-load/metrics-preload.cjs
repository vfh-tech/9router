// Server preload: exposes event loop delay, RSS and CPU counters on METRICS_PORT (default 3321).
const { monitorEventLoopDelay } = require("node:perf_hooks");
const http = require("node:http");
const hist = monitorEventLoopDelay({ resolution: 10 });
hist.enable();
const started = Date.now();
let peakRss = 0;
http.createServer((req, res) => {
  const rss = process.memoryUsage().rss;
  if (rss > peakRss) peakRss = rss;
  const ms = (ns) => Math.round(ns / 1e6);
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({
    uptimeSec: Math.round((Date.now() - started) / 1000),
    elDelayMs: { p50: ms(hist.percentile(50)), p95: ms(hist.percentile(95)), p99: ms(hist.percentile(99)), max: ms(hist.max) },
    rssMb: Math.round(rss / 1048576),
    peakRssMb: Math.round(peakRss / 1048576),
    cpu: process.cpuUsage(),
  }));
}).listen(Number(process.env.METRICS_PORT || 3321), "127.0.0.1");
