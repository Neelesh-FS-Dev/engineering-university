---
id: L001
slug: from-url-to-rendered-page
module: networking-browser
order: 1
day: 1
title: "From URL to rendered page: DNS, TCP, TLS, HTTP and the browser pipeline"
summary: "What happens between pressing Enter on a URL and seeing pixels: name resolution, connection setup, encryption, the HTTP exchange, and how the browser turns bytes into a page."
difficulty: intermediate
prerequisites: []
tags: [dns, tcp, tls, http, browser, rendering, latency]
related: []
status: drafted
quiz:
  - question: "Why does a second request to the same host often skip DNS and the TCP and TLS handshakes?"
    options:
      - "The browser caches DNS answers for the TTL and reuses open connections (keep-alive or HTTP/2 multiplexing)."
      - "TLS certificates are stored permanently on the server."
      - "DNS is never needed after the first page load."
      - "HTTP/1.1 sends requests without a connection."
    answer: 0
    explanation: "Resolvers and browsers cache DNS answers until the TTL expires, and an open connection can carry many requests. Keep-alive (HTTP/1.1) and multiplexing (HTTP/2, HTTP/3) exist to avoid paying the setup cost again."
  - question: "In TLS 1.3, how many round trips does a full handshake add before application data can flow?"
    options:
      - "Zero"
      - "One"
      - "Two"
      - "Four"
    answer: 1
    explanation: "A full TLS 1.3 handshake takes one round trip after the TCP handshake. The client sends its key share in the first message, so the server can respond with its key share and certificate in the same round trip."
  - question: "What is the main reason a browser can start rendering before the whole HTML document has arrived?"
    options:
      - "The HTML parser is incremental: it builds the DOM from bytes as they arrive."
      - "Browsers skip the layout step for large documents."
      - "The server sends the CSS before the HTML."
      - "JavaScript is executed on a separate server."
    answer: 0
    explanation: "HTML parsing is streamed. The DOM grows as tokens arrive, though parser-blocking scripts and stylesheets can delay rendering."
interview:
  - question: "Walk me through what happens when a user types https://example.com and presses Enter."
    level: intermediate
    answer: "The browser checks its caches, then resolves the host through DNS: the OS resolver asks a recursive resolver, which walks root, TLD and authoritative servers and caches the answer for its TTL. The browser opens a TCP connection (SYN, SYN-ACK, ACK: one round trip) to the resolved IP and port 443. It then runs a TLS 1.3 handshake over that connection (one round trip) to negotiate keys, verify the server certificate chain and agree on an application protocol through ALPN. The browser sends an HTTP request, and the server replies with a status line, headers and a body. The response is parsed incrementally into the DOM and CSSOM, then combined into a render tree, laid out, painted and composited. Subresources such as scripts, images and fonts trigger more requests, often over reused connections."
    signal_source: author
    follow_ups:
      - "Where can each step be cached, and what controls that cache?"
      - "What changes if the server uses HTTP/3?"
      - "Which of these steps can block the first paint?"
  - question: "Why does HTTP/2 not remove head-of-line blocking completely?"
    level: advanced
    answer: "HTTP/2 multiplexes many streams over one TCP connection, so the HTTP layer no longer waits for one response before starting another. TCP, however, delivers bytes in order. If a single packet is lost, every stream on that connection waits until the retransmission arrives, even streams whose data already arrived. HTTP/3 moves transport to QUIC over UDP, where each stream has independent loss recovery, so a lost packet only delays the stream it belongs to."
    signal_source: author
    follow_ups:
      - "Why does QUIC also combine the transport and TLS handshakes?"
      - "What does this mean for a server behind a poor mobile network?"
  - question: "A page loads fast on your laptop but slowly on a phone. Where do you start?"
    level: beginner
    answer: "Separate the phases before guessing. Measure DNS, TCP connect, TLS, time to first byte and download time, using browser DevTools network timings or a script. A high RTT makes every handshake expensive, so reducing round trips (connection reuse, HTTP/2 or HTTP/3, TLS session resumption) matters more than bandwidth. Then check the render path: render-blocking CSS and synchronous scripts, and large images. Use the same network throttling profile on the laptop to reproduce the problem before changing code."
    signal_source: author
    follow_ups:
      - "Why does bandwidth matter less than round trips for small resources?"
references:
  - title: "RFC 1035: Domain names, implementation and specification"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc1035
    type: rfc
    difficulty: advanced
    why: "The original DNS specification. Read it for message format and caching rules."
  - title: "RFC 9293: Transmission Control Protocol"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc9293
    type: rfc
    difficulty: advanced
    why: "The current TCP specification, consolidating the connection and congestion rules."
  - title: "RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc8446
    type: rfc
    difficulty: advanced
    why: "Defines the one-round-trip handshake and 0-RTT resumption described in this lesson."
  - title: "RFC 8305: Happy Eyeballs Version 2"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc8305
    type: rfc
    difficulty: advanced
    why: "Explains how browsers race IPv4 and IPv6 connection attempts."
  - title: "RFC 9110: HTTP Semantics"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc9110
    type: rfc
    difficulty: advanced
    why: "Shared HTTP semantics for all versions: methods, status codes, headers and caching."
  - title: "RFC 9114: HTTP/3"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc9114
    type: rfc
    difficulty: advanced
    why: "The HTTP/3 mapping onto QUIC, including per-stream loss recovery."
  - title: "HTTP overview"
    source: MDN Web Docs
    url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview
    type: official-docs
    difficulty: beginner
    why: "A readable introduction to HTTP requests, responses and their parts."
  - title: "HTTP caching"
    source: MDN Web Docs
    url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching
    type: official-docs
    difficulty: intermediate
    why: "Explains freshness, validators and the cache directives used in the lesson."
  - title: "Cross-Origin Resource Sharing (CORS)"
    source: MDN Web Docs
    url: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS
    type: official-docs
    difficulty: intermediate
    why: "Covers preflight requests and why CORS is a browser policy, not server access control."
  - title: "Document Object Model"
    source: MDN Web Docs
    url: https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model
    type: official-docs
    difficulty: beginner
    why: "The tree the HTML parser builds, which the rendering pipeline then uses."
  - title: "Critical rendering path"
    source: web.dev (Google)
    url: https://web.dev/articles/critical-rendering-path
    type: article
    difficulty: intermediate
    why: "The rendering pipeline in browser order, with the effect of blocking resources."
  - title: "Node.js DNS module"
    source: Node.js
    url: https://nodejs.org/api/dns.html
    type: official-docs
    difficulty: beginner
    why: "The lookup API used by the practical example."
  - title: "Node.js TLS module"
    source: Node.js
    url: https://nodejs.org/api/tls.html
    type: official-docs
    difficulty: intermediate
    why: "The TLS API used by the practical example, including ALPN and verification options."

---

## What is it

When you press Enter on a URL, several independent systems cooperate. Your browser turns the text into a request, a resolver converts a host name into an IP address, the operating system opens a TCP connection, a TLS handshake protects that connection, an HTTP server sends a response, and the browser parses that response into a page you can see and interact with. Each step adds latency, and each can fail in its own way.

The short version is a chain of round trips. Every round trip costs at least the physical distance between you and the server, so on a phone network with 100 ms of round-trip time, a page that needs five sequential round trips spends at least half a second before any of its content can be used.

## Why does it exist

The web is a set of layered protocols, each solving one problem. DNS maps names to addresses so that servers can move without changing their names. TCP provides reliable, ordered byte streams over an unreliable network. TLS adds confidentiality, integrity and server authentication on top of TCP. HTTP defines the request and response vocabulary: methods, status codes, headers and caching rules. The browser then applies a rendering pipeline to a document that is still arriving.

Knowing which layer owns which delay is the core skill. Most performance problems are not in the code you wrote; they are in the number and order of round trips.

## Prerequisites

- You should know what an IP address and a port are.
- You should have seen an HTTP request and response in DevTools.
- Basic knowledge of what a certificate is helps, but is not required.

## How it works internally

**Name resolution.** The browser first checks its own DNS cache, then asks the operating system. The OS asks a recursive resolver (usually your ISP, a corporate resolver, or a public one). The recursive resolver walks the hierarchy if it has no cached answer: a root server points to the top-level domain server (for example `.com`), which points to the authoritative server for the domain, which returns the address records. Each answer carries a TTL, and every cache in the chain honours it. DNS normally uses UDP port 53, and switches to TCP when responses are too large. The protocol is specified in [RFC 1035](https://www.rfc-editor.org/rfc/rfc1035).

**Connection setup.** A TCP connection starts with a three-way handshake: the client sends SYN, the server answers SYN-ACK, and the client confirms with ACK. That is one round trip before any application data moves. TCP then ramps its sending rate with slow start and congestion control, so a new connection is slower than a warmed-up one for its first few hundred kilobytes. The rules are in [RFC 9293](https://www.rfc-editor.org/rfc/rfc9293).

**Encryption.** TLS 1.3 needs one round trip after TCP. The client sends a ClientHello containing supported cipher suites and its key share. The server replies with its own key share, its certificate chain, and a signature over the handshake transcript proving it owns the certificate's private key. Both sides derive the same symmetric keys from the key exchange. The client verifies the certificate chain against its trusted roots and the host name. The protocol is defined in [RFC 8446](https://www.rfc-editor.org/rfc/rfc8446). ALPN, an extension in that handshake, lets the client and server agree on HTTP/1.1, HTTP/2 or HTTP/3 without an extra round trip.

**HTTP exchange.** An HTTP request has a method, a target, headers and optionally a body. A response has a status code, headers and a body. [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110) defines the shared semantics for all HTTP versions. Caching is controlled by headers such as `Cache-Control` and validators such as `ETag`. A conditional request with `If-None-Match` can return `304 Not Modified`, which costs a round trip but no body.

**Protocol versions.** HTTP/1.1 uses one request at a time per connection, so browsers open several connections per host. HTTP/2 multiplexes streams over one TCP connection and compresses headers. HTTP/3 ([RFC 9114](https://www.rfc-editor.org/rfc/rfc9114)) runs over QUIC on UDP, merges the transport and TLS handshakes, and gives each stream independent loss recovery.

**Rendering.** The browser's HTML parser is incremental. It produces DOM nodes as bytes arrive, and a preload scanner starts fetching subresources ahead of the parser. CSS builds the CSSOM. The DOM and CSSOM combine into a render tree of visible elements. Layout computes geometry, paint fills pixels into layers, and compositing assembles the layers on the GPU. A synchronous `<script>` in the head blocks parsing, and a stylesheet blocks rendering until it is parsed. The [critical rendering path](https://web.dev/articles/critical-rendering-path) guide explains the order in detail, and the [DOM reference on MDN](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model) describes the objects the parser creates.

## Step-by-step execution flow

1. The browser normalises the URL and checks the HSTS list. If the host requires HTTPS, it upgrades `http://` to `https://`.
2. It checks the HTTP cache for a fresh response. A fresh response is served with no network traffic.
3. It resolves the host name, using the DNS cache when possible.
4. It opens a TCP connection to the IP address on port 443, or reuses an open one to the same origin.
5. It runs the TLS handshake, verifies the certificate, and negotiates the application protocol through ALPN.
6. It sends the HTTP request with headers such as `Accept`, cookies and conditional validators.
7. The server responds. The browser stores the response according to its cache headers.
8. The HTML parser builds the DOM. Discovered stylesheets, scripts and images are fetched in parallel.
9. Render-blocking CSS finishes parsing. The browser builds the render tree, runs layout, and paints the first frame.
10. Deferred or module scripts run after parsing. Later interactions run as tasks on the event loop.

## Architecture

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as Recursive resolver
  participant S as Web server
  B->>R: DNS query for example.com
  R-->>B: A / AAAA records (cached for TTL)
  B->>S: TCP SYN
  S-->>B: SYN-ACK
  B->>S: ACK (+ TLS ClientHello)
  S-->>B: ServerHello, certificate, Finished
  B->>S: Finished, HTTP request
  S-->>B: HTTP response (status, headers, body)
  Note over B: Parse HTML, fetch subresources, render
```

Think of the request as a postal delivery. DNS is the address book, TCP is the registered-mail receipt that confirms the recipient is there, TLS is the sealed envelope, and HTTP is the letter's format. The browser is the reader who starts reading the letter before the last page arrives.

## Real-world analogy

A restaurant with a reservation desk, a host, a kitchen and a dining room. DNS is the directory that tells you which building to visit. TCP is the host confirming you are at the table. TLS is the agreement to speak privately. HTTP is the order and the dish. The rendering pipeline is the dining room, which serves each course as soon as it is ready instead of waiting for the whole menu. Each step has a waiting time you can reduce: keep the table booked for the next course, or remember the building's address.

## Practical example

Run this script from a terminal to see the three setup phases in isolation. It uses only Node.js built-in modules.

## Production-level code examples

This example is production-style: it sets timeouts, handles errors, and exits non-zero on failure.

```js
// handshake-timing.mjs: measures DNS, TCP and TLS for one HTTPS URL.
// Usage: node handshake-timing.mjs https://example.com
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import { performance } from 'node:perf_hooks';

const url = new URL(process.argv[2] ?? 'https://example.com');
const port = Number(url.port) || (url.protocol === 'https:' ? 443 : 80);
const ms = (start) => Math.round((performance.now() - start) * 10) / 10;

async function timeDns(host) {
  const t = performance.now();
  const { address } = await dns.lookup(host);
  return { address, ms: ms(t) };
}

function timeTcp(address, port) {
  return new Promise((resolve, reject) => {
    const t = performance.now();
    const socket = net.connect({ host: address, port }, () => resolve({ socket, ms: ms(t) }));
    socket.once('error', reject);
    socket.setTimeout(10_000, () => socket.destroy(new Error('TCP connect timed out')));
  });
}

function timeTls(socket, servername) {
  return new Promise((resolve, reject) => {
    const t = performance.now();
    const secure = tls.connect({ socket, servername, ALPNProtocols: ['http/1.1'] }, () => {
      const info = { protocol: secure.getProtocol(), cipher: secure.getCipher().name, ms: ms(t) };
      secure.end();
      resolve(info);
    });
    secure.once('error', reject);
  });
}

try {
  const dnsResult = await timeDns(url.hostname);
  const { socket, ms: tcpMs } = await timeTcp(dnsResult.address, port);
  const tlsResult = url.protocol === 'https:' ? await timeTls(socket, url.hostname) : null;
  if (!tlsResult) socket.end();
  console.log(JSON.stringify({ host: url.hostname, dns: dnsResult, tcp: { ms: tcpMs }, tls: tlsResult }, null, 2));
} catch (err) {
  console.error(`request setup failed: ${err.code ?? err.message}`);
  process.exitCode = 1;
}
```

Running it against `https://example.com` prints the resolved address, the TCP connect time, and the TLS protocol and cipher. A failed lookup exits with a non-zero code and a message such as `ENOTFOUND`. The timings are one sample from one machine, so compare runs rather than trusting a single number.

## Trade-offs

- **Caching versus freshness.** A long `max-age` removes round trips but can serve stale content. Validators such as `ETag` keep freshness checks cheap.
- **Connection reuse versus fairness.** A single long-lived HTTP/2 connection carries many streams, but one lossy connection slows all of them. HTTP/3 reduces that coupling.
- **Many subdomains versus one origin.** Sharding across hosts once increased parallelism for HTTP/1.1. With HTTP/2 it adds DNS and handshake cost and wastes the single connection.
- **Preconnect and preload.** These start connections early but cost bandwidth and battery if the resource is not used.

## Performance implications

- Round trips dominate small resources. Each new connection adds roughly one RTT for TCP, one for TLS 1.3, and one for the request itself.
- TCP slow start limits throughput at first, so the initial congestion window matters for the first response.
- A synchronous script in the head delays the first paint, because the parser stops until the script has loaded and executed.
- A cache hit costs no network time. Sending `Cache-Control: immutable` with content-hashed file names avoids revalidation entirely.
- Use `Server-Timing` or DevTools' network waterfall to see each phase for a real page.

## Security considerations

- HTTPS protects confidentiality and integrity in transit, but not the server's behaviour. Validate every input on the server.
- Certificate validation depends on the host name. Never disable it in production code. A self-signed certificate in development should be trusted explicitly, not by turning verification off.
- DNS is not authenticated by default. DNSSEC signs records, and DNS over HTTPS or TLS encrypts the query. Neither removes the need for TLS on the connection.
- TLS 1.3 0-RTT resumption sends early data before the handshake completes, so it can be replayed. Only allow it for requests that are safe to repeat, such as idempotent `GET`s.
- Cookies need `Secure`, `HttpOnly` and a `SameSite` value. CORS is a browser policy that relaxes the same-origin rule for specific origins; it is not an access control on the server.

## Scalability considerations

- A CDN places content near users, so the RTT to the first hop is small. The origin then sees only cache misses.
- Connection reuse and HTTP/2 or HTTP/3 reduce the number of handshakes per page, which lowers CPU load on the TLS terminator.
- Keep-alive timeouts and connection limits on the server and load balancer must be set deliberately. Too short means many handshakes; too long means idle connections consume memory.
- DNS-based load balancing depends on TTLs. A low TTL lets you move traffic quickly, but increases resolver load.

## Common mistakes

- **Treating DNS as instant.** A bad resolver or a long negative cache can make a healthy site look down for minutes. Test with `dig` or `nslookup` to separate DNS from HTTP problems.
- **Assuming HTTPS means secure application code.** TLS does not stop SQL injection, broken access control or unsafe redirects.
- **Disabling certificate verification to fix a local error.** This creates a hole that is easy to ship to production.
- **Blocking rendering with third-party scripts.** A single synchronous tag in the head can delay the whole page.
- **Reading cache headers incorrectly.** `no-cache` means "revalidate before use", not "do not cache". `no-store` is the directive that forbids storing.

## Edge cases and failure scenarios

- **Stale DNS after a server move.** Clients keep the old address until the TTL expires. Plan migrations by lowering the TTL in advance.
- **Certificate expiry or a missing intermediate certificate.** Browsers reject the connection with an error that looks like a network failure. Check the full chain, not just the leaf certificate.
- **IPv6 unreachable but advertised.** Browsers use Happy Eyeballs ([RFC 8305](https://www.rfc-editor.org/rfc/rfc8305)): they race IPv4 and IPv6 attempts so a broken IPv6 path adds only a short delay.
- **A lost packet on HTTP/2 over TCP.** All streams on the connection wait for the retransmission, which is head-of-line blocking at the transport layer.
- **A redirect loop.** Each redirect costs a full round trip. Browsers stop after a limit and report the loop.
- **Connection reset during a long response.** Clients must retry idempotent requests and must not retry non-idempotent ones without an idempotency key.

## Debugging and troubleshooting

Work from the bottom of the stack upwards.

1. **DNS.** Run `dig example.com` and `dig @8.8.8.8 example.com`. Different answers suggest a resolver cache or split DNS.
2. **TCP.** Run `nc -vz example.com 443`. A timeout points to a firewall or a routing problem; a refusal points to nothing listening.
3. **TLS.** Run `openssl s_client -connect example.com:443 -servername example.com`. It prints the certificate chain, the negotiated protocol and any verification error.
4. **HTTP.** Run `curl -sv -o /dev/null https://example.com` to see the status code, headers and timing.
5. **Browser.** Open DevTools, disable the cache, throttle the network, and read the waterfall. The Timing tab splits each request into DNS, connect, SSL, waiting (TTFB) and download.

When a request fails only in the browser, check CORS headers and mixed content warnings in the console before assuming the network is at fault.

## Best practices

- Reuse connections. Keep-alive is on by default in modern clients, so do not disable it to work around a bug.
- Serve content-hashed static assets with long-lived `Cache-Control` headers, and short or validated caching for HTML.
- Use HTTP/2 or HTTP/3 at the edge, and terminate TLS close to the user.
- Put render-blocking CSS in the head and defer non-critical scripts with `defer` or `type="module"`.
- Set explicit timeouts on every outbound call in server code, so one slow dependency does not hold connections open forever.

## Frequently asked questions

**Why is HTTPS slower than HTTP?** It is not, after setup. TLS adds at least one round trip per new connection and some CPU for the handshake. Reused connections pay this cost once. Modern servers resume sessions to avoid most of it.

**Does a CDN change DNS?** Yes. The host name usually points to the CDN, which returns addresses close to the user. The origin then serves only cache misses.

**Why does `curl` work but the browser does not?** The browser applies CORS, mixed content rules, cookies and a cache. Run the same request with those settings or read the console error.

**What does a 304 response save?** It saves the response body. It still costs a round trip for the validation request.

## Interview questions

**Q: Walk me through what happens when a user types https://example.com and presses Enter.**
The browser checks its caches, resolves the host through DNS, and opens a TCP connection to port 443. It then runs a TLS 1.3 handshake to verify the certificate and derive keys, sends an HTTP request, and parses the response incrementally into the DOM and CSSOM. The render tree is laid out, painted and composited, and subresources trigger more requests over reused connections.

**Q: Why does HTTP/2 not remove head-of-line blocking completely?**
HTTP/2 multiplexes streams over one TCP connection, so the HTTP layer no longer waits for one response before sending another. TCP still delivers bytes in order, so one lost packet stalls every stream on the connection until it is retransmitted. HTTP/3 uses QUIC over UDP, where each stream recovers its own losses.

**Q: A page loads fast on a laptop but slowly on a phone. Where do you start?**
Measure each phase before changing code. High round-trip time makes every handshake expensive, so reducing round trips through connection reuse, HTTP/2 or HTTP/3, and TLS resumption helps most for small resources. Then check render-blocking resources and large images, and reproduce the problem with network throttling on a laptop.

## Practical assignment

1. Run `handshake-timing.mjs` against three sites in different countries or networks, such as your home connection and a phone hotspot. Record DNS, TCP and TLS times for each.
2. Open DevTools on one site, throttle to "Slow 4G", reload with the cache disabled, and identify the longest phase in the Timing tab for the main document.
3. Write a one-page explanation of why the second page load of the same site is faster, naming the cache and connection-reuse mechanisms involved.
4. Stretch: use `openssl s_client` to find the certificate's expiry date and the intermediate certificates in the chain for a site of your choice.

## Revision notes

- DNS: recursive resolver walks root, TLD and authoritative servers; answers are cached for their TTL.
- TCP: SYN, SYN-ACK, ACK. One round trip. Slow start limits early throughput.
- TLS 1.3: one round trip for a full handshake; ALPN picks the HTTP version in the same handshake.
- HTTP/2: multiplexed streams, one TCP connection, transport-level head-of-line blocking.
- HTTP/3: QUIC over UDP, per-stream loss recovery, combined transport and TLS handshake.
- Caching: fresh cache hits make no request; `ETag` and `If-None-Match` return 304.
- Rendering: DOM and CSSOM → render tree → layout → paint → composite. Synchronous scripts and CSS block rendering.
- Measure by phase. Round trips dominate small resources.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each. Start with [RFC 8446](https://www.rfc-editor.org/rfc/rfc8446) if you want the exact TLS 1.3 handshake, and with the [MDN HTTP overview](https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview) for a readable tour of requests and responses.
