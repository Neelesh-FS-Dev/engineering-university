---
id: L002
slug: event-loop-and-async-execution
module: js-ts-internals
order: 1
day: 2
title: "The event loop, microtasks and async execution"
summary: "How JavaScript runs one thing at a time yet handles timers, promises and I/O: the call stack, task queues, microtasks, and the rules that decide what runs next."
difficulty: intermediate
prerequisites: []
tags: [javascript, event-loop, promises, async, microtasks, concurrency]
related: [L001]
status: drafted
quiz:
  - question: "In a browser or Node.js, when does the microtask queue drain?"
    options:
      - "Once per second, on a timer."
      - "After each task finishes, and again after each callback that empties the stack."
      - "Only when the page is idle."
      - "Never while a promise is pending."
    answer: 1
    explanation: "Microtasks, such as promise reactions and queueMicrotask callbacks, run as soon as the call stack is empty, before the next task begins. A long microtask chain therefore delays rendering and I/O."
  - question: "Which callback runs first: a promise reaction or a setTimeout(fn, 0) callback scheduled in the same script?"
    options:
      - "The setTimeout callback, because timers are faster."
      - "The promise reaction, because microtasks run before the next task."
      - "They run at the same time on separate threads."
      - "It depends on the order of the code lines."
    answer: 1
    explanation: "The promise reaction is a microtask and runs when the current script's stack empties. A timer is a task on a later turn of the event loop, so it runs after all pending microtasks."
  - question: "What is the main risk of an unbounded Promise.all over ten thousand URLs?"
    options:
      - "Promises cannot wait longer than one second."
      - "It can open thousands of sockets at once, exhausting memory, file descriptors or a remote rate limit."
      - "Promise.all discards the results."
      - "It runs synchronously and blocks the thread."
    answer: 1
    explanation: "Promise.all starts every operation immediately. Concurrency must be bounded with a limiter so the process and the remote service are not overwhelmed."
interview:
  - question: "Explain the event loop to a senior engineer. What is actually single-threaded in Node.js?"
    level: senior
    answer: "JavaScript code runs on one thread with one call stack. The event loop takes the next task from a queue when the stack is empty. Node.js adds libuv, which runs timers, I/O polling, and a thread pool for some operations such as file system calls, DNS lookups and some crypto. Those operations run off the JavaScript thread and deliver callbacks back to the queue. Microtasks (promise reactions and process.nextTick) drain between each phase. So the single thread is the JavaScript execution, not the whole process. The practical consequence is that CPU-heavy synchronous work blocks every request, while slow I/O does not block the thread at all."
    signal_source: author
    follow_ups:
      - "Which Node.js phases exist, and where do setTimeout and setImmediate run?"
      - "How would you detect that the event loop is blocked in production?"
  - question: "Why can a recursive promise chain starve I/O?"
    level: advanced
    answer: "Microtasks run until the microtask queue is empty, before any task or I/O callback. If each promise resolution schedules another microtask, the queue never empties, so the event loop never returns to I/O or timers. The fix is to yield to the macrotask queue, for example with setImmediate or a small await of a timer, every N iterations."
    signal_source: author
    follow_ups:
      - "What does process.nextTick add to this problem?"
      - "How would you write a loop that processes 10 million items without blocking?"
  - question: "Two requests update the same row through an async handler. What goes wrong, and how do you prevent it?"
    level: intermediate
    answer: "Async code interleaves at every await. Each handler reads the row, awaits, then writes. Both reads can happen before either write, so one update is lost. This is a race condition at the database level, not a JavaScript threading problem. Prevent it with a single atomic statement (for example, UPDATE ... SET count = count + 1), a conditional update with a version column, or a transaction with a row lock. JavaScript's single thread does not protect data shared outside the process."
    signal_source: author
    follow_ups:
      - "When is optimistic locking better than a row lock?"
      - "Does running one Node.js process per CPU core remove this race?"
references:
  - title: "The event loop"
    source: MDN Web Docs
    url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop
    type: official-docs
    difficulty: intermediate
    why: "The call stack, task queue and run-to-completion model, with clear diagrams."
  - title: "Using microtasks in JavaScript with queueMicrotask()"
    source: MDN Web Docs
    url: https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide
    type: official-docs
    difficulty: intermediate
    why: "Explains when microtasks run and why they can delay rendering."
  - title: "The Node.js event loop, timers, and process.nextTick()"
    source: Node.js
    url: https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick
    type: official-docs
    difficulty: intermediate
    why: "The official description of the libuv phases and the nextTick queue."
  - title: "HTML Standard: event loops"
    source: WHATWG
    url: https://html.spec.whatwg.org/multipage/webappapis.html
    type: spec
    difficulty: advanced
    why: "The formal browser event loop model, including task sources and microtask checkpoints."
  - title: "Using promises"
    source: MDN Web Docs
    url: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises
    type: official-docs
    difficulty: beginner
    why: "Promise composition, error handling and the behaviour of Promise.all."
  - title: "Performance measurement APIs (perf_hooks)"
    source: Node.js
    url: https://nodejs.org/api/perf_hooks.html
    type: official-docs
    difficulty: intermediate
    why: "Documents monitorEventLoopDelay and high-resolution timers used in the debugging section."
  - title: "Process API: unhandled rejections"
    source: Node.js
    url: https://nodejs.org/api/process.html
    type: official-docs
    difficulty: intermediate
    why: "Documents process events such as unhandledRejection and signal handling for shutdown."

---

## What is it

JavaScript runs your code on one thread with one call stack. The event loop is the mechanism that lets that single thread handle timers, network responses and user input without waiting. It works like a waiter who takes one order at a time: when the current dish is served, the waiter takes the next ticket from the queue. The waiter does not stand at the kitchen door while the steak cooks.

Two ideas make this precise. A task is a unit of work that the runtime schedules, such as a timer firing, a network message arriving, or a click. A microtask is a smaller unit that runs right after the current work finishes and before the next task starts. Promise callbacks are microtasks. Understanding which queue a callback sits in explains most of the ordering questions that come up in interviews and in production bugs.

## Why does it exist

Waiting is the expensive part of most programs. A typical web handler spends most of its time waiting for a database, a cache or another service. A thread-per-request model dedicates a stack and an OS thread to each waiting request. An event loop lets one thread keep thousands of connections open by doing the work only when a response arrives.

The trade-off is that the single thread is shared by everything. Any synchronous code that runs for 200 milliseconds delays every other request by 200 milliseconds. The model is excellent for I/O-bound work and poor for CPU-bound work on the main thread. Almost every Node.js performance problem is one of these two cases in disguise.

## Prerequisites

- You should be comfortable with functions, closures and `async`/`await` syntax.
- You should know what a promise represents: a value that will be available later, or an error.
- Basic knowledge of what a thread and a process are is enough.

## How it works internally

**The call stack.** Every synchronous function call pushes a frame. When the frame returns, it is popped. JavaScript runs to completion: a function that starts running finishes before anything else runs on the same thread. A `while (true)` loop never yields.

**Task queues.** Callbacks from timers, I/O and user events are placed in queues by the host environment. The event loop repeatedly takes one task from a queue when the stack is empty, runs it to completion, and then drains the microtask queue.

**Microtasks.** Promise reactions (`then`, `catch`, `finally`, and the continuation after `await`) and `queueMicrotask` callbacks go into the microtask queue. The queue drains completely before the next task. If a microtask schedules another microtask, that one also runs before any task. The [MDN event loop guide](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop) and the [microtask guide](https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide) describe this model for browsers. The [HTML specification](https://html.spec.whatwg.org/multipage/webappapis.html) defines it formally.

**Node.js extras.** Node.js uses libuv. Its loop has phases: timers, pending callbacks, idle and prepare, poll (waiting for I/O), check (where `setImmediate` callbacks run), and close callbacks. `process.nextTick` has its own queue that drains after each operation and before promise microtasks. The [Node.js event loop guide](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick) gives the official description.

**Where the thread pool fits.** Operations such as `fs.readFile`, `dns.lookup` and some crypto functions run on libuv's thread pool. The JavaScript thread is free while they run, and the callback is queued when they finish.

## Step-by-step execution flow

Take this script and follow it in order.

```js
setTimeout(() => console.log('timer'), 0);
Promise.resolve().then(() => console.log('promise'));
console.log('sync');
```

1. The script runs top to bottom on the call stack. `setTimeout` registers a timer. The promise callback is queued as a microtask because the promise is already resolved.
2. `console.log('sync')` prints `sync`.
3. The stack is empty. The microtask queue drains: `promise` is printed.
4. The event loop takes the next task: the timer. `timer` is printed.

The output is `sync`, `promise`, `timer`. The `0` in `setTimeout` is a minimum delay, not a guarantee. The callback still waits for the current script and all pending microtasks.

## Architecture

```mermaid
flowchart LR
  S[Call stack] -->|empty| M[Microtask queue]
  M -->|drained| T[Task queues: timers, I/O, UI]
  T -->|one task| S
  P[libuv thread pool] -->|completed work| T
  T -.->|setImmediate in Node| C[Check phase]
```

The loop is not a separate scheduler you control. It is a cycle the runtime runs forever: one task, then all microtasks, then the next task. Your code only chooses which queue a callback goes into.

## Real-world analogy

Think of a single cashier at a bakery. A customer is served completely before the next one starts (run to completion). Quick follow-up requests from the same customer, such as "and a napkin", are handled before the next customer, because they are part of the same transaction (microtasks). New customers queue at the door (tasks). A customer who has to fetch something from the back room does not stop the cashier: the cashier takes the next customer and returns when the item arrives (asynchronous I/O).

## Practical example

Run the ordering demo in CommonJS. The file extension matters: in ES modules, the top-level code runs inside a promise job, which changes the order of `process.nextTick` relative to promise callbacks.

```js
// order.cjs: ordering of nextTick, promises, timers and I/O callbacks in Node.js.
const fs = require('node:fs');
const log = [];
setTimeout(() => log.push('timeout 0'), 0);
setImmediate(() => log.push('setImmediate'));
process.nextTick(() => log.push('nextTick'));
Promise.resolve().then(() => log.push('promise microtask'));
fs.readFile(__filename, () => {
  setTimeout(() => log.push('timeout inside I/O'), 0);
  setImmediate(() => log.push('immediate inside I/O'));
  queueMicrotask(() => { log.push('microtask inside I/O'); setTimeout(() => console.log(log.join('\n')), 5); });
});
```

Typical output begins `nextTick`, `promise microtask`. Inside an I/O callback, `immediate inside I/O` always runs before `timeout inside I/O`. In the main module, the order of `timeout 0` and `setImmediate` is not guaranteed: it depends on how long the process took to start. Do not write code that depends on that order.

## Production-level code examples

Unbounded concurrency is the most common production mistake in async code. This helper runs tasks with a fixed limit, keeps results in input order, and stops scheduling after the first error.

```js
// mapWithLimit: run an async worker over items with at most `limit` in flight.
export async function mapWithLimit(items, limit, worker) {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit must be a positive integer');
  const results = new Array(items.length);
  let next = 0;
  let failed = null;

  async function lane() {
    while (failed === null && next < items.length) {
      const i = next++;
      try {
        results[i] = await worker(items[i], i);
      } catch (err) {
        failed ??= err; // stop starting new work; in-flight tasks finish
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  if (failed) throw failed;
  return results;
}
```

Usage: `await mapWithLimit(urls, 8, (url) => fetch(url).then((r) => r.json()))`. Eight requests are in flight at most. The number 8 is a placeholder: choose it from the remote service's rate limit and your connection pool size.

The helper was run in a scratch directory with timers of different lengths. Peak concurrency was exactly 2 when the limit was 2, results came back in input order, a limit of 0 threw a `RangeError`, and a failing item rejected the whole call.

## Trade-offs

- **Promise.all versus sequential awaits.** `Promise.all` is fastest when the tasks are independent and the service can take the load. Sequential `await` is simpler and safer when each step depends on the previous one.
- **Bounded concurrency versus throughput.** A limit protects the downstream service but caps throughput. Measure the knee of the latency curve before choosing a value.
- **`setImmediate` versus `setTimeout(fn, 0)`.** `setImmediate` yields to I/O in the check phase; a zero-delay timer waits for the timers phase. Both let I/O run, but at different points.
- **Promises versus callbacks.** Promises give composition and error propagation. Callbacks are lighter and used in some low-level APIs, but they are easier to get wrong.

## Performance implications

- A synchronous operation longer than a frame (about 16 milliseconds in a browser) causes dropped frames. In Node.js, the same delay delays every in-flight request.
- Measure event loop delay in Node.js with `perf_hooks.monitorEventLoopDelay`, which reports the distribution of lags between callbacks. The [perf_hooks reference](https://nodejs.org/api/perf_hooks.html) documents the API.
- Chunk long CPU work and yield between chunks with `setImmediate`, or move it to a worker thread or a separate process.
- Microtask chains are fast individually, but they starve the loop if they never end. Watch for recursive `await` loops with no I/O in them.

## Security considerations

- Async code widens the window for time-of-check to time-of-use bugs: a check passes, then an `await` lets another request change the state before the write. Re-check inside the transaction that performs the write.
- Unbounded concurrency is a denial-of-service risk against your own service: one client that triggers thousands of outbound calls can exhaust sockets.
- A rejected promise that nobody handles can crash the process in recent Node.js versions. Handle errors at the boundary, and log unhandled rejections before exit.
- Do not block the loop with regular expressions that have catastrophic backtracking on user input. A single request can pin the thread.

## Scalability considerations

- One Node.js process uses one JavaScript thread. Scale across cores with multiple processes (cluster mode, or one process per container) behind a load balancer.
- Keep the loop responsive: move CPU-heavy work such as image processing or large JSON parsing into worker threads.
- Bound every queue and pool: database connections, outbound HTTP agents, and in-memory job queues.
- Use backpressure in streams so that a slow consumer does not force unbounded buffering.

## Common mistakes

- **Assuming `await` yields to other work immediately.** It yields to the microtask queue. Other tasks such as I/O still wait until microtasks are empty.
- **Forgetting `await` inside `forEach`.** `array.forEach(async (x) => ...)` returns before the promises finish. Use `for...of` with `await`, or `Promise.all` with `map`.
- **Treating `setTimeout(fn, 0)` as immediate.** It is a minimum delay, and the callback waits behind pending work.
- **Racing read-modify-write across awaits.** Each `await` is a point where another request can run. Use atomic database statements or transactions.
- **Writing `Promise.all` over unbounded input.** Start with a limiter.

## Edge cases and failure scenarios

- **Rejections nobody handles.** Node.js terminates by default on unhandled rejections in recent versions. A missing `await` on a background task can therefore crash the process.
- **Timers after shutdown.** A timer scheduled during shutdown can keep the process alive. Clear intervals and close servers on `SIGTERM`.
- **Re-entrancy.** A callback that synchronously calls back into the code that triggered it can see half-updated state. Keep state changes complete before emitting events.
- **Very deep synchronous recursion.** Deep recursion hits the stack limit and throws `RangeError: Maximum call stack size exceeded`. Use iteration or an explicit stack.
- **Clock jumps.** `setTimeout` relies on a monotonic clock in Node.js, but application logic that compares `Date.now()` values can break when the system clock changes.

## Debugging and troubleshooting

1. **Reproduce the order.** Log with a monotonic clock (`performance.now()`) and a sequence number, not only with `Date.now()`.
2. **Find the blocker.** Run `node --cpu-prof` or use the built-in inspector to capture a CPU profile during the slow period. The hot function is usually the answer.
3. **Measure lag.** Record `monitorEventLoopDelay` percentiles. A p99 above 100 milliseconds under normal load means something is blocking.
4. **Trace async context.** `AsyncLocalStorage` from `node:async_hooks` carries request IDs through awaits, which makes logs from concurrent requests readable.
5. **Check for leaks.** Track pending promises and timers during a load test. Growing counts mean work is scheduled faster than it completes.

## Best practices

- Keep handlers async all the way down, and never mix callbacks and promises in the same function.
- Bound concurrency for every fan-out.
- Use `AbortController` and timeouts for outbound calls, so a slow dependency cannot hold work forever.
- Keep synchronous functions short and pure. Move parsing of large payloads off the request path.
- Treat `process.nextTick` as a low-level tool. Most code should use `await` or `queueMicrotask`.

## Frequently asked questions

**Is `await` the same as blocking?** No. `await` suspends the current function and returns control to the event loop. Other tasks run while the awaited promise is pending.

**Why did my callback run before my `setTimeout`?** Microtasks run before the next task. A promise callback or `queueMicrotask` callback always runs before any timer that was scheduled in the same turn.

**Is JavaScript multithreaded?** The language has one thread of execution per agent. Workers, child processes and the runtime's own thread pool run other code in parallel.

**Does `async` make code faster?** It makes waiting cheap. It does not make CPU work faster.

## Interview questions

**Q: Explain the event loop to a senior engineer. What is actually single-threaded in Node.js?**
JavaScript runs on one thread with one call stack. The event loop takes the next task when the stack is empty and drains microtasks between tasks. libuv handles timers, I/O polling and a thread pool for some operations, and delivers their callbacks back to the queue. The single thread is the JavaScript execution. Synchronous CPU work blocks every request, while slow I/O does not block the thread.

**Q: Why can a recursive promise chain starve I/O?**
Microtasks run until the queue is empty, before any task or I/O callback. If each resolution schedules another microtask, the loop never returns to I/O or timers. Yield to the task queue periodically with `setImmediate` or a timer.

**Q: Two requests update the same row through an async handler. What goes wrong?**
Each handler reads, awaits, then writes. Both reads can happen before either write, so an update is lost. This is a database race, not a threading problem. Use one atomic `UPDATE ... SET count = count + 1`, a version column, or a transaction with a row lock.

## Practical assignment

1. Run the ordering demo as a `.cjs` file, then as an `.mjs` file. Record the difference in the position of `nextTick`.
2. Write a loop that sums the numbers from 1 to 50 million. Measure event loop delay during the loop with `monitorEventLoopDelay`. Then chunk the loop with `setImmediate` every 100,000 iterations and compare the p99 lag.
3. Use `mapWithLimit` to fetch 200 URLs with limits 1, 8 and 50 against a local test server you control. Plot total time and peak open sockets. Explain where the curve flattens.
4. Reproduce the lost-update race with two concurrent requests against an in-memory counter that awaits between read and write. Fix it three ways and compare.

## Revision notes

- One call stack. Run to completion. Nothing else runs on the thread during a synchronous function.
- After each task, drain all microtasks (promise reactions, `queueMicrotask`). Then take the next task.
- Node.js: `process.nextTick` queue, then promise microtasks; timers, poll, check (`setImmediate`), close.
- Inside an I/O callback, `setImmediate` runs before a zero-delay timer.
- Bound concurrency for any fan-out. `Promise.all` starts everything at once.
- Each `await` is a point where other work runs. Re-check state after awaits, or use atomic writes.
- Measure event loop lag before guessing. Move CPU-heavy work off the main thread.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each. Read the [MDN event loop guide](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop) first, then the Node.js guide if you work on the server.
