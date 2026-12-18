// Local checkout service with a fault-injection switch. Never run this in production.
// POST /chaos?fault=0.2&latencyMs=50 sets the failure ratio (0 to 1) and added latency; /chaos?fault=0&latencyMs=0 resets.
import http from 'node:http';

const port = Number(process.env.PORT || 3200);
let fault = 0;
let latencyMs = 0;
let orders = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);

  if (url.pathname === '/chaos') {
    fault = Math.min(1, Math.max(0, Number(url.searchParams.get('fault') ?? fault)));
    latencyMs = Math.max(0, Number(url.searchParams.get('latencyMs') ?? latencyMs));
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ fault, latencyMs }));
  }

  if (url.pathname === '/checkout') {
    if (latencyMs > 0) await sleep(latencyMs);
    if (Math.random() < fault) {
      res.writeHead(503, { 'content-type': 'application/json', 'retry-after': '1' });
      return res.end(JSON.stringify({ error: 'injected fault' }));
    }
    orders += 1;
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, orderId: orders }));
  }

  res.writeHead(404);
  res.end();
});

server.listen(port, '127.0.0.1', () => console.error(`checkout server on ${port}`));
