# HTTP load harness

Separate-process load test for the production build. A stub upstream answers with SSE after a fixed delay, a load client sends requests at a fixed rate, and a server preload reports event loop delay and memory.

Results from this harness and the decisions taken from them are in the local brain vault (`brain/codebase/perf-baseline.md`, not tracked).

## Files

- `upstream.mjs`: stub OpenAI-compatible upstream. `UPSTREAM_PORT` (3320), `UPSTREAM_DELAY_MS` (5). `GET /__count` returns the number of requests served.
- `seed.mjs`: prepares a fresh instance through the dashboard API. Logs in with `SEED_PASSWORD`, creates one OpenAI-compatible node, two API-key connections and one gateway API key. Writes the key to `KEY_FILE`.
- `loadgen.mjs`: open-loop client for `/v1/chat/completions`. Prints one JSON line with latency percentiles, error counts, slow requests, per-second p95 and server metrics.
- `metrics-preload.cjs`: server preload that serves `GET /metrics` on `METRICS_PORT` (3321).
- `diag.cjs`: server preload that logs event loop delay, process memory and host memory pressure every second, and every synchronous call slower than `DIAG_SLOW_MS` (20) with a stack: fs calls, `node:sqlite` exec and statement steps, GC pauses. Output goes to `DIAG_LOG`.

## Run

From the repository root after `npm run build`:

```bash
export LOAD_DIR=$(mktemp -d)
node tests/perf/http-load/upstream.mjs &
cd .next/standalone
DATA_DIR="$LOAD_DIR" PORT=3333 HOSTNAME=127.0.0.1 INITIAL_PASSWORD=loadtest-password \
  NODE_OPTIONS="--require=$OLDPWD/tests/perf/http-load/metrics-preload.cjs" \
  node custom-server.js --port 3333 &
cd "$OLDPWD"
TARGET_PORT=3333 KEY_FILE="$LOAD_DIR/key.txt" node tests/perf/http-load/seed.mjs
TARGET_PORT=3333 KEY_FILE="$LOAD_DIR/key.txt" RATE=100 DURATION_S=60 node tests/perf/http-load/loadgen.mjs
```

Add `--require=.../diag.cjs` with `DIAG_LOG=$LOAD_DIR/diag.log` to the server `NODE_OPTIONS` when hunting a stall. To reproduce a stall on a large database, fill `usageHistory` with about 75,000 rows first; a fresh small database does not show it.

## Reading the result

- The upstream delay sets a floor on latency. Run the client against `TARGET_PORT=3320` once as a control.
- `errors` counts transport failures and the 30 s client timeout. `non200` counts every non-200 response.
- `achievedRate` below `targetRate` means the client ran out of in-flight slots or stalled.
- Compare runs on the same host state. Note the load average and free memory next to every number.
