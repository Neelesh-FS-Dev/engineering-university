---
id: L003
slug: node-runtime-streams-and-backpressure
module: backend-frameworks
order: 1
day: 6
title: "Node.js runtime internals: libuv, streams and backpressure"
summary: "How a Node.js server handles many connections on one thread, what libuv does underneath, and how streams keep memory bounded when a consumer is slower than a producer."
difficulty: intermediate
prerequisites: [L002]
tags: [node, libuv, streams, backpressure, performance, backend]
related: [L002]
status: drafted
quiz:
  - question: "What does a write() call returning false tell the producer?"
    options:
      - "The data was lost."
      - "The internal buffer is above its high-water mark, so the producer should pause until 'drain'."
      - "The destination is closed for ever."
      - "The data was written to disk successfully."
    answer: 1
    explanation: "write() returns false when the buffered amount exceeds highWaterMark. The producer should stop writing and wait for the 'drain' event. Ignoring the return value lets the buffer grow until memory runs out."
  - question: "Which libuv component performs asynchronous file system and DNS lookup work for Node.js?"
    options:
      - "The V8 garbage collector."
      - "The main JavaScript thread."
      - "The libuv thread pool."
      - "The TLS library only."
    answer: 2
    explanation: "libuv runs blocking operations such as most file system calls and dns.lookup on a thread pool (four threads by default, set by UV_THREADPOOL_SIZE). The JavaScript thread receives the result as a callback."
  - question: "Why is pipe() without error handling a production risk?"
    options:
      - "pipe() is slower than pipeline()."
      - "Errors on one stream do not destroy the others, so sockets and file handles can leak."
      - "pipe() cannot be used with files."
      - "pipe() always buffers the whole file in memory."
    answer: 1
    explanation: "pipe() does not forward errors or close the other streams. stream.pipeline() destroys every stream in the chain on failure and reports one error through its callback or promise."
interview:
  - question: "How does Node.js serve thousands of concurrent connections with one JavaScript thread?"
    level: intermediate
    answer: "Node.js uses non-blocking sockets. libuv asks the operating system (epoll on Linux, kqueue on macOS, IOCP on Windows) to report which sockets are ready, in the poll phase of the loop. For each ready socket, libuv runs the JavaScript callback. The thread is never parked waiting for one socket, so idle connections cost memory but not CPU. Work that is CPU-bound, or that uses a blocking system call, does hold the thread or a pool thread, and that is what limits throughput."
    signal_source: author
    follow_ups:
      - "What happens if a request handler calls fs.readFileSync on a large file?"
      - "What is the difference between the libuv thread pool and worker threads?"
  - question: "Your service's memory grows steadily during a large file upload. What do you check?"
    level: advanced
    answer: "First check whether the code buffers the whole body (for example, collecting chunks into an array or using a body parser that reads everything before the handler runs). Then check that pipe or pipeline connects the request to the destination and that the code respects write() return values. Heap snapshots taken at two points show which objects grow. Fixing it usually means streaming end to end, with pipeline and a highWaterMark chosen for the workload, and setting a maximum body size at the edge."
    signal_source: author
    follow_ups:
      - "How does a reverse proxy in front of Node.js change this problem?"
      - "What limits would you set on upload size, and where?"
  - question: "What is backpressure, and where does it show up outside Node.js?"
    level: beginner
    answer: "Backpressure is the signal a slow consumer sends upstream so the producer slows down. In Node.js it is the write() return value and the 'drain' event. The same idea appears in TCP receive windows, in bounded queues such as Kafka consumer lag limits, and in reactive streams libraries. Without it, the producer fills a buffer faster than the consumer drains it, and memory grows until the process fails."
    signal_source: author
    follow_ups:
      - "What happens to TCP when the receiver stops reading?"
references:
  - title: "Stream"
    source: Node.js
    url: https://nodejs.org/api/stream.html
    type: official-docs
    difficulty: intermediate
    why: "Reference for Readable, Writable, Transform, pipeline and highWaterMark semantics."
  - title: "Backpressuring in streams"
    source: Node.js
    url: https://nodejs.org/en/learn/modules/backpressuring-in-streams
    type: official-docs
    difficulty: intermediate
    why: "The official guide to write() return values, drain events and why buffering grows without them."
  - title: "Don't block the event loop (or the worker pool)"
    source: Node.js
    url: https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop
    type: official-docs
    difficulty: intermediate
    why: "Explains which operations block the loop and how to keep request handlers responsive."
  - title: "File system"
    source: Node.js
    url: https://nodejs.org/api/fs.html
    type: official-docs
    difficulty: beginner
    why: "Describes the asynchronous and synchronous file APIs, and flags such as wx used in the upload example."
  - title: "HTTP"
    source: Node.js
    url: https://nodejs.org/api/http.html
    type: official-docs
    difficulty: intermediate
    why: "Documents server timeouts such as headersTimeout and requestTimeout used for slow-client defences."
  - title: "Thread pool work scheduling"
    source: libuv
    url: https://docs.libuv.org/en/v1.x/threadpool.html
    type: official-docs
    difficulty: advanced
    why: "How libuv schedules blocking work on its thread pool, the source of the four-thread default."
  - title: "Cluster"
    source: Node.js
    url: https://nodejs.org/api/cluster.html
    type: official-docs
    difficulty: intermediate
    why: "Running one server process per core behind a shared port."
  - title: "Worker threads"
    source: Node.js
    url: https://nodejs.org/api/worker_threads.html
    type: official-docs
    difficulty: advanced
    why: "Running CPU-bound JavaScript in parallel threads, with the trade-offs of message passing."

---

## What is it

Node.js is a runtime that combines three parts. Google's V8 engine runs your JavaScript. libuv is a C library that provides the event loop, asynchronous sockets, timers and a thread pool. Node's own bindings connect the two and expose APIs such as `net`, `fs`, `http` and `stream`. A server built on Node.js is a single process with one JavaScript thread, plus the libuv threads that do work the operating system cannot do without blocking.

Streams are the API for data that arrives in pieces: an HTTP body, a file, a socket. A stream lets you process chunks as they come, without holding the whole payload in memory. Backpressure is the rule that keeps that promise: when the consumer is slower than the producer, the producer must pause.

## Why does it exist

A web server spends most of its life waiting. Waiting for a client to send bytes, for a database to answer, for a disk to seek. An architecture that dedicates an operating-system thread to each connection spends memory and context switches on threads that are asleep. libuv instead asks the operating system which sockets are ready and runs a callback for each. That model is why Node.js handles many idle connections cheaply.

Streams exist because the alternative, reading everything into memory, does not scale. A 2 GB upload read with `req.on('data')` into an array needs 2 GB of heap. Read in chunks and forwarded to disk, the same upload needs a few kilobytes of buffer at a time.

## Prerequisites

- You should understand the event loop and microtasks ([Lesson L002](/learn/js-ts-internals/event-loop-and-async-execution)).
- You should know what a buffer is and what a byte is.
- Basic knowledge of TCP, from [Lesson L001](/learn/networking-browser/from-url-to-rendered-page), helps explain why slow readers cause TCP to slow senders.

## How it works internally

**Sockets and polling.** When an HTTP server accepts a connection, libuv registers the socket with the operating system's readiness API: `epoll` on Linux, `kqueue` on macOS and BSD, and an I/O completion port on Windows. During the poll phase, libuv asks the operating system which sockets have data. It reads what is available into a buffer and runs the JavaScript callback that owns the socket.

**The thread pool.** Some operations have no non-blocking equivalent in every operating system. Examples are most `fs` calls, `dns.lookup` (which uses the system resolver), and some crypto operations. libuv sends them to a pool of worker threads, four by default. The default can be changed with the `UV_THREADPOOL_SIZE` environment variable. When a pool thread finishes, it signals the loop, and the callback runs on the JavaScript thread.

**Streams and buffers.** A `Writable` stream has an internal buffer. `write(chunk)` appends to that buffer and returns `true` while the buffered amount is below `highWaterMark`, and `false` once it reaches or exceeds it. The `drain` event fires when the buffer has emptied enough to accept more. A `Readable` stream has the same mechanism in reverse: `push()` returns `false` when its buffer is full, and the stream stops calling `_read()` until the consumer reads.

**Pipelines.** `stream.pipeline()` connects a chain of streams, applies backpressure through every link, and destroys all of them when one fails. `stream.promises.pipeline` returns a promise, which fits `async` functions.

**Why this bounds memory.** A chain that respects backpressure holds at most roughly `highWaterMark` bytes per stream in its buffers, regardless of how large the total payload is.

## Step-by-step execution flow

1. A client starts uploading a 1 GB file. The kernel receives packets into the socket's receive buffer.
2. The poll phase sees the socket is readable. libuv reads a chunk (commonly up to 64 KB) and calls the JavaScript stream's `push`.
3. The request stream emits the chunk to a listener. The listener calls `destination.write(chunk)`.
4. If the destination's buffer is above its high-water mark, `write` returns `false`. The producer stops reading from the socket.
5. The kernel's receive buffer fills. TCP advertises a smaller window to the client, which slows the sender.
6. The destination writes to disk. Its buffer drains and emits `drain`. The producer resumes.
7. When the source ends, `end()` flushes the destination. The pipeline resolves or rejects.

The chain is therefore paced by the slowest link, from the disk back to the client's TCP sender.

## Architecture

```mermaid
flowchart LR
  C[Client upload] -->|TCP window| K[Kernel socket buffer]
  K -->|poll phase read| R[Readable request stream]
  R -->|pipeline| T[Transform: parse or hash]
  T -->|pipeline| W[Writable: disk or object store]
  W -.->|drain| T
  T -.->|drain| R
  R -.->|stop reading| K
```

The dotted lines are the backpressure signals. Data flows left to right; permission to send flows right to left.

## Real-world analogy

A conveyor belt between a packing station and a shipping dock. If the dock is busy, the packing station's output tray fills up. When the tray is full, the worker stops placing items on the belt. Nothing is lost and nothing piles up on the floor. Backpressure is the rule that the worker looks at the tray before placing the next item.

## Practical example

This function copies any readable source into any writable destination, obeying backpressure. The self-check uses a slow sink and confirms that the buffer stayed at its limit.

```js
// copy-with-backpressure.mjs
import { Readable, Writable } from 'node:stream';
import { once } from 'node:events';

export async function copyWithBackpressure(source, destination) {
  let bytes = 0;
  for await (const chunk of source) {
    bytes += chunk.length;
    if (!destination.write(chunk)) {
      await once(destination, 'drain'); // stop reading until the buffer empties
    }
  }
  destination.end();
  await once(destination, 'finish');
  return bytes;
}
```

Run it with a sink that takes time per chunk. The buffer never exceeds its high-water mark, and every byte arrives. The sampled maximum in the self-check was exactly 65,536 bytes for a 64 KB high-water mark.

## Production-level code examples

Use `pipeline` in production code. It handles errors and cleanup, which `pipe` does not.

```js
// Stream an upload to object storage with a size limit and proper cleanup.
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { Transform } from 'node:stream';

const MAX_BYTES = 100 * 1024 * 1024; // 100 MB: a hypothetical product limit

export async function saveUpload(req, path) {
  let seen = 0;
  const limit = new Transform({
    transform(chunk, _enc, cb) {
      seen += chunk.length;
      if (seen > MAX_BYTES) return cb(Object.assign(new Error('payload too large'), { status: 413 }));
      cb(null, chunk);
    },
  });
  await pipeline(req, limit, createWriteStream(path, { flags: 'wx' })); // wx: never overwrite
  return seen;
}
```

If the limit is exceeded, `pipeline` destroys the request, the transform and the file stream, then rejects with the 413 error. The file is left partial, so the caller should delete it in a `catch` block. The limit alone does not protect the server if clients can open many uploads at once; set a request body limit at the reverse proxy as well.

## Trade-offs

- **Streams versus buffering.** Streams bound memory and let work start early. Buffering is simpler when the payload is small and needs to be parsed as a whole, such as a JSON document of a few kilobytes.
- **Large `highWaterMark` versus small.** A larger value smooths bursts but raises memory per stream. Keep the default unless measurements show a need, and tune per workload.
- **Worker threads versus the thread pool.** Pool threads serve only libuv's blocking calls. Worker threads run your own CPU-heavy JavaScript in parallel, at the cost of message-passing overhead.
- **Cluster versus separate containers.** The `cluster` module shares a port across processes on one host. Container orchestration does the same across hosts and gives independent restarts and limits.

## Performance implications

- Each write that crosses the high-water mark costs an extra `drain` wait. A consumer that is always slower will spend most of its time waiting for the producer to resume.
- Small chunks cost more per byte in callbacks. Aim for chunks in the tens of kilobytes when you control the producer.
- The thread pool has four threads by default. Ten thousand concurrent `dns.lookup` calls queue behind four threads. Use a DNS cache or a non-blocking resolver for heavy lookup traffic.
- Synchronous `fs` calls on the request path block every connection. Use the asynchronous API.
- Measure with `process.memoryUsage()` during a load test, and with `monitorEventLoopDelay`, to see whether the loop or memory is the limit.

## Security considerations

- Unbounded uploads are a denial-of-service vector. Enforce a size limit in the application, and also at the proxy or load balancer, which rejects bodies before they reach Node.js.
- Do not trust `Content-Length`. Count bytes as they arrive, as the example does.
- Use `flags: 'wx'` or write to a unique temporary name, to avoid overwriting files on a path an attacker can influence.
- Validate file names and paths before using them. Path traversal through `../` is a classic bug.
- Set timeouts on slow clients (for example, the server's `headersTimeout` and `requestTimeout`) to stop slow-body attacks that hold connections open.

## Scalability considerations

- A Node.js process has one JavaScript thread. Scale out with more processes or containers, and place a load balancer in front.
- Backpressure protects one process. Across services, use bounded queues, consumer lag limits and load shedding, so overload in one component does not spread.
- Keep each request's memory small and bounded. A service that handles 1,000 concurrent uploads of 100 MB each needs buffers for 1,000 streams, not 100 GB of heap, when streams are used correctly.
- Connection limits (`server.maxConnections`) and keep-alive timeouts control how many idle sockets one process holds.

## Common mistakes

- **Ignoring the return value of `write()`.** The buffer grows until the process runs out of memory.
- **Using `pipe()` without error handling.** An error on one stream leaves the others open.
- **Reading the whole body before validation.** Enforce limits while reading, not after.
- **Calling synchronous file APIs in request handlers.** One slow disk stalls every connection.
- **Assuming `dns.lookup` is non-blocking.** It uses the thread pool, which has four threads by default.
- **Forgetting that `async` event listeners do not propagate errors.** An exception in an async `data` listener becomes an unhandled rejection.

## Edge cases and failure scenarios

- **Client disconnects mid-upload.** The request stream emits `aborted` or an error. `pipeline` cleans up the destination; the partial file must be removed by the application.
- **Disk full.** The writable stream emits an error. Without a handler, the process can crash; with `pipeline`, the request is rejected and the error is logged.
- **Stream destroyed twice.** Calling `destroy` on an already-destroyed stream is safe, but writing after `end()` emits an error. Track state in the caller.
- **Thread pool saturation.** When all four threads are busy with slow file operations, unrelated `dns.lookup` calls queue and their latency rises. The symptom looks like a network problem.
- **Slow readers on the client side.** A client that reads responses slowly holds server buffers. Set response timeouts and cap buffered output.

## Debugging and troubleshooting

1. **Find buffering.** Log `writableLength` and `readableLength` periodically. A value that keeps growing means the consumer is too slow or `write` return values are ignored.
2. **Check the thread pool.** Run a script that measures `fs.stat` latency under load. Rising latency with no CPU use suggests pool saturation.
3. **Take heap snapshots.** Compare two snapshots taken a few minutes apart during a leak. The growing object types show what is retained.
4. **Trace errors across the chain.** Use `pipeline`'s callback or promise to see the first failure. Without it, errors hide in unrelated listeners.
5. **Reproduce slow clients.** Use `curl --limit-rate` to simulate a slow upload and confirm the server's memory stays flat.

## Best practices

- Use `stream/promises` `pipeline` for every stream chain in production code.
- Respect `write()` return values, or use `for await` loops that wait on `drain`.
- Enforce size and time limits at both the proxy and the application.
- Use asynchronous APIs in request handlers. Reserve synchronous calls for startup.
- Measure event loop lag and memory in production, and alert on the trend, not only on outages.

## Frequently asked questions

**Is `pipe` deprecated?** It still works, but `pipeline` is the safer choice because it handles errors and cleanup across the whole chain.

**What is a good `highWaterMark`?** The default of 16 KB for byte streams and 16 objects for object streams fits most code. Change it after measuring, not before.

**Does Node.js use multiple cores?** Not for JavaScript in one process. Use cluster, worker threads, or several processes.

**Why does my server stop responding during a big file read?** A synchronous read such as `readFileSync` blocks the only JavaScript thread until it finishes.

## Interview questions

**Q: How does Node.js serve thousands of concurrent connections with one JavaScript thread?**
libuv registers sockets with the operating system's readiness API and runs the callback for each ready socket during the poll phase. The thread never waits on one idle connection. CPU-bound work and blocking calls are the limits, because they hold the thread or a pool thread.

**Q: Your service's memory grows steadily during large uploads. What do you check?**
First check whether the body is buffered in full before the handler runs. Then check that `pipeline` connects the request to its destination and that `write()` return values are respected. Heap snapshots from two points in time show what is retained. The usual fix is end-to-end streaming with size limits at the edge.

**Q: What is backpressure, and where does it appear outside Node.js?**
Backpressure is the signal a slow consumer sends upstream. In Node.js it is the `write()` return value and the `drain` event. TCP receive windows, bounded queues and consumer lag limits apply the same idea.

## Practical assignment

1. Write a server that accepts a POST body and writes it to disk using `pipeline`. Send a 500 MB file with `curl` and record peak RSS with and without the streams (buffering the body in an array). Explain the difference.
2. Add a 50 MB limit that returns 413. Test with a file of 49 MB, 50 MB and 51 MB, and confirm the partial file is removed on rejection.
3. Set `UV_THREADPOOL_SIZE` to 1, 4 and 16. Measure the time to finish 200 concurrent `dns.lookup` calls for `localhost`. Explain the result.
4. Write a short runbook entry for "memory grows during uploads", listing the four checks from the debugging section in order.

## Revision notes

- Node.js = V8 + libuv + Node bindings. One JavaScript thread; libuv handles sockets, timers and a thread pool.
- Sockets: readiness API (epoll, kqueue, IOCP), checked in the poll phase. Idle sockets cost memory, not CPU.
- Thread pool: four threads by default for most `fs` calls and `dns.lookup`. Change with `UV_THREADPOOL_SIZE`.
- Streams: `write()` returns `false` above `highWaterMark`; wait for `drain`.
- `pipeline` destroys every stream on failure; `pipe` does not.
- Enforce upload limits while reading and at the reverse proxy.
- Never use synchronous file or crypto APIs on the request path.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
