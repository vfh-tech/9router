import http from "node:http";

const enc = new TextEncoder();
const PORT = Number(process.env.UPSTREAM_PORT || 3320);
const DELAY_MS = Number(process.env.UPSTREAM_DELAY_MS || 5);

const SSE = [
  'data: {"id":"x","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"role":"assistant"},"finish_reason":null}]}\n\n',
  'data: {"id":"x","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"ok"},"finish_reason":null}]}\n\n',
  'data: {"id":"x","object":"chat.completion.chunk","choices":[{"index":0,"delta":{},"finish_reason":"stop","usage":{"prompt_tokens":10,"completion_tokens":2,"total_tokens":12}}]}\n\n',
  'data: [DONE]\n\n',
];
const JSON_BODY = JSON.stringify({
  id: "x", object: "chat.completion", created: 1, model: "stub",
  choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
  usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 },
});

let count = 0;
http.createServer((req, res) => {
  req.resume();
  if (req.url === "/__count") { res.end(String(count)); return; }
  count++;
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    let stream = true;
    try { stream = JSON.parse(body).stream !== false; } catch {}
    setTimeout(() => {
      if (stream) {
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
        for (const f of SSE) res.write(enc.encode(f));
        res.end();
      } else {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON_BODY);
      }
    }, DELAY_MS);
  });
}).listen(PORT, "127.0.0.1", () => console.log("upstream on", PORT));
