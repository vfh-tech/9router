// Seeds a fresh 9Router instance through its dashboard API: one OpenAI-compatible node,
// two API-key connections and one gateway API key. Writes the key to KEY_FILE.
import fs from "node:fs";

const BASE = `http://127.0.0.1:${Number(process.env.TARGET_PORT || 3333)}`;
const PASSWORD = process.env.SEED_PASSWORD || "loadtest-password";
const UPSTREAM = process.env.UPSTREAM_BASE || "http://127.0.0.1:3320/v1";
const KEY_FILE = process.env.KEY_FILE || "/tmp/opencode-load-key.txt";

async function call(method, path, body, cookie) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: res.status, json, res };
}

async function waitForHealth() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`server at ${BASE} did not become healthy`);
}

await waitForHealth();

const login = await call("POST", "/api/auth/login", { password: PASSWORD });
if (login.status !== 200) throw new Error(`login failed: ${login.status} ${JSON.stringify(login.json)}`);
const token = login.res.headers.getSetCookie().map((c) => c.match(/^auth_token=([^;]+)/)).find(Boolean)[1];
const cookie = `auth_token=${token}`;

const nodeRes = await call("POST", "/api/provider-nodes", {
  name: "Load Test Node", prefix: "loadtest", apiType: "chat", baseUrl: UPSTREAM,
}, cookie);
if (nodeRes.status !== 201) throw new Error(`provider node failed: ${nodeRes.status} ${JSON.stringify(nodeRes.json)}`);
const node = nodeRes.json.node;

for (let i = 0; i < 2; i++) {
  const conn = await call("POST", "/api/providers", { provider: node.id, apiKey: `sk-load-${i}`, name: `load-conn-${i}` }, cookie);
  if (conn.status !== 201) throw new Error(`connection ${i} failed: ${conn.status} ${JSON.stringify(conn.json)}`);
}

const keyRes = await call("POST", "/api/keys", { name: "loadtest" }, cookie);
if (keyRes.status !== 201) throw new Error(`api key failed: ${keyRes.status} ${JSON.stringify(keyRes.json)}`);
fs.writeFileSync(KEY_FILE, keyRes.json.key);

console.log(JSON.stringify({ node: node.id, modelPrefix: node.prefix, keyFile: KEY_FILE }));
