---
id: L004
slug: jvm-memory-model-and-concurrency
module: java-jvm
order: 1
day: 3
title: "The JVM memory model, visibility and race conditions"
summary: "Why Java threads can see stale values, what happens-before guarantees, how volatile and atomic classes fix visibility and lost updates, and how to read a thread dump."
difficulty: intermediate
prerequisites: [L002]
tags: [java, jvm, concurrency, memory-model, volatile, atomic, threads]
related: [L002, L011]
status: drafted
quiz:
  - question: "A thread sets a plain boolean field to true, and another thread loops until it sees true. Why can the loop never end?"
    options:
      - "Java does not allow boolean fields to be shared between threads."
      - "Without a happens-before relationship, the JIT compiler may hoist the read out of the loop, so the reader never sees the write."
      - "The loop runs on the operating system's main thread, which cannot be interrupted."
      - "Garbage collection pauses the writer thread forever."
    answer: 1
    explanation: "The Java memory model gives no guarantee that a write by one thread becomes visible to another without synchronisation. A volatile write and read establish that guarantee, which is why the flag must be volatile."
  - question: "Two threads each run counter++ one million times on a plain int. What can you say about the result?"
    options:
      - "It is always two million."
      - "It can be less than two million, because the increment is a read, an add and a write that can interleave."
      - "It is always exactly the value of the first thread."
      - "It is undefined, so the program crashes."
    answer: 1
    explanation: "counter++ is not atomic. Two threads can read the same value and both write value plus one, losing an update. AtomicInteger.incrementAndGet performs the whole operation atomically."
  - question: "Which statement about volatile is correct?"
    options:
      - "volatile makes compound operations such as check-then-act atomic."
      - "volatile guarantees visibility and ordering of a single read or write, but not atomicity of compound operations."
      - "volatile replaces synchronized in every case."
      - "volatile fields are stored in the thread's stack."
    answer: 1
    explanation: "volatile provides visibility and ordering for each access. A check-then-act sequence still needs a lock or an atomic compare-and-set."
interview:
  - question: "What does happens-before mean in Java, and which actions create it?"
    level: intermediate
    answer: "Happens-before is the memory model's ordering rule. If action A happens-before action B, then B sees the effects of A. The rules that create it include: program order within one thread; a monitor unlock happens-before every later lock of the same monitor; a write to a volatile field happens-before every later read of that field; Thread.start happens-before any action in the started thread; and all actions in a thread happen-before another thread's Thread.join returns. Without one of these edges, the JVM and the CPU may reorder operations and a reader can see stale or partially constructed objects."
    signal_source: author
    follow_ups:
      - "Why is a final field safe to read without synchronisation after construction?"
      - "What is the difference between volatile and synchronized for visibility?"
  - question: "Why does ConcurrentHashMap scale better than a synchronized HashMap, and what are its limits?"
    level: advanced
    answer: "A synchronized map serialises every operation on one lock. ConcurrentHashMap uses fine-grained locking and compare-and-set on bins, so reads usually take no lock and writes lock only the bin they touch. Compound operations still need care: computeIfAbsent runs its function while holding a bin lock, so a slow or re-entrant function can block other writers, and separate get-then-put calls are not atomic together."
    signal_source: author
    follow_ups:
      - "What does computeIfAbsent do if the mapping function calls back into the same map?"
      - "When would you prefer a Caffeine cache over a ConcurrentHashMap?"
  - question: "A production service's latency rises and threads sit in BLOCKED state. How do you find the cause?"
    level: senior
    answer: "Take three thread dumps, about ten seconds apart, with jcmd <pid> Thread.print or jstack. Look for threads in BLOCKED waiting on the same monitor address, and for the owner that holds it. A lock owner that is itself waiting on I/O (a database or HTTP call made inside a synchronized block) is the most common cause. Confirm with a flame graph or JFR recording. The fix is usually to shorten the critical section, move I/O outside the lock, or use a pool with a timeout so waiting threads fail fast."
    signal_source: author
    follow_ups:
      - "What is the difference between BLOCKED and WAITING in a thread dump?"
      - "How would virtual threads change this picture?"
references:
  - title: "The Java Language Specification, Chapter 17: Threads and Locks"
    source: Oracle
    url: https://docs.oracle.com/javase/specs/jls/se17/html/jls-17.html
    type: spec
    difficulty: advanced
    why: "The normative definition of the memory model and happens-before used throughout this lesson."
  - title: "java.util.concurrent.atomic"
    source: Oracle (Java 17 API)
    url: https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/atomic/package-summary.html
    type: official-docs
    difficulty: intermediate
    why: "Reference for AtomicInteger and the other lock-free variables."
  - title: "ConcurrentHashMap"
    source: Oracle (Java 17 API)
    url: https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html
    type: official-docs
    difficulty: intermediate
    why: "Documents the atomicity guarantees of computeIfAbsent and the limits of compound operations."
  - title: "ReentrantLock"
    source: Oracle (Java 17 API)
    url: https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/locks/ReentrantLock.html
    type: official-docs
    difficulty: intermediate
    why: "Explicit locks with tryLock timeouts, used to avoid deadlocks."
  - title: "Executors"
    source: Oracle (Java 17 API)
    url: https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/Executors.html
    type: official-docs
    difficulty: intermediate
    why: "Thread pool factories and the trade-offs of unbounded pools."
  - title: "CompletableFuture"
    source: Oracle (Java 17 API)
    url: https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/CompletableFuture.html
    type: official-docs
    difficulty: intermediate
    why: "Asynchronous composition and the threads its callbacks run on."
  - title: "JEP 444: Virtual Threads"
    source: OpenJDK
    url: https://openjdk.org/jeps/444
    type: spec
    difficulty: intermediate
    why: "The design of virtual threads and why they do not change the memory model."
  - title: "HotSpot Virtual Machine Garbage Collection Tuning Guide (Java 17)"
    source: Oracle
    url: https://docs.oracle.com/en/java/javase/17/gctuning/
    type: official-docs
    difficulty: advanced
    why: "Collector options and the pause and throughput trade-offs for Java 17."
  - title: "Troubleshooting Guide for Java SE 17"
    source: Oracle
    url: https://docs.oracle.com/en/java/javase/17/troubleshoot/troubleshooting-guide.html
    type: official-docs
    difficulty: intermediate
    why: "The jcmd, jstack and Flight Recorder tools used in the debugging section."
---

## What is it

The Java Virtual Machine runs your bytecode on real CPUs. Each thread has its own stack, but heap objects are shared. The Java Memory Model, specified in [JLS chapter 17](https://docs.oracle.com/javase/specs/jls/se17/html/jls-17.html), defines when a write by one thread is guaranteed to be seen by a read in another thread. Without that guarantee, the compiler and the processor are free to reorder and cache values, so two threads can disagree about the state of the same object.

Concurrency bugs in Java are almost always one of two kinds. A visibility bug means one thread does not see another's write. A race condition means two threads interleave a read-modify-write sequence and one update is lost. The memory model and the `java.util.concurrent` package exist to prevent both.

## Why does it exist

Modern CPUs have per-core caches and store buffers, and compilers reorder instructions to go faster. A single-threaded program does not notice any of this, because the reordering is invisible to the thread that performs it. Once a second thread reads the same data, the reordering becomes visible. The memory model is the contract that lets the JIT and the hardware optimise freely while still giving programmers rules they can reason about.

## Prerequisites

- You should know what a thread is and how `Thread.start` and `join` work.
- You should understand the event loop and why interleaving happens ([Lesson L002](/learn/js-ts-internals/event-loop-and-async-execution)). The JVM is preemptive: threads can switch at almost any instruction, which is a stronger form of the same problem.
- You should know what a heap and a stack are.

## How it works internally

**Happens-before.** The memory model is built on one relation. If action A happens-before action B, then B must see A's effects. The edges that create it are:

- Program order within one thread.
- Unlocking a monitor happens-before every later lock on the same monitor.
- A write to a `volatile` field happens-before every later read of that field.
- `Thread.start()` happens-before any action in the started thread.
- Every action in a thread happens-before `Thread.join()` on that thread returns.
- Default initialisation of a field happens-before any other action.

Two actions with no chain of these edges between them are concurrent. The JVM may show either thread's view of the other's writes.

**Volatile.** A `volatile` field has two effects: each read sees the most recent write in the total order of volatile accesses, and reads and writes around it cannot be reordered across it in the way that would break visibility. It does not make `x++` atomic. Reading a volatile, adding one and writing it back is three operations, and another thread can interleave between them.

**Synchronized and locks.** `synchronized` and `ReentrantLock` provide mutual exclusion and the happens-before edge at unlock and lock. Use them when a set of fields must change together, for example a balance and a transaction log.

**Atomic classes.** `AtomicInteger`, `AtomicReference` and friends use compare-and-set instructions supplied by the processor. `incrementAndGet` is a loop: read the value, compute the new value, and try to swap it in; if another thread changed it, retry. This is lock-free for a single variable.

**Final fields.** A `final` field is safe to read without synchronisation once the constructor has finished, provided the object did not escape the constructor. This is the reason immutable value objects are easy to share.

**Garbage collection and threads.** GC pauses stop all application threads at safepoints. A thread that is waiting on a lock is not running, so a long pause looks like a stall in every thread. Heap pressure therefore shows up as latency across the whole service, not in one thread.

## Step-by-step execution flow

Consider two threads that increment a shared counter with `counter++`.

1. Thread A reads `counter` into a register. Its value is 10.
2. Thread B reads `counter`. Its value is also 10, because A has not written yet.
3. Thread A adds one and writes 11.
4. Thread B adds one to its copy and writes 11.
5. The counter is 11. Two increments happened and only one is visible.

With `AtomicInteger.incrementAndGet`, step 2 would read 11 if A had already written. Or, if B's compare-and-set fails because A changed the value, B retries with the new value and writes 12.

## Architecture

```mermaid
flowchart LR
  A[Thread A] -->|write volatile flag| H[(Shared heap)]
  H -->|read volatile flag| B[Thread B]
  A -.->|happens-before edge| B
  subgraph Per-core caches
    CA[Cache A]
    CB[Cache B]
  end
  A --- CA
  B --- CB
```

Without the volatile write and read, the dotted happens-before edge does not exist, and thread B may keep reading its cached copy. The memory model is the rulebook that says when the caches must be synchronised.

## Real-world analogy

Two people editing one shared spreadsheet, each working from a printed copy. If both print before either writes back, the second person overwrites the first person's change. That is the lost update. A visibility bug is someone who never reprints: they keep working from the old copy forever. A lock is the rule "only one person edits at a time". An atomic operation is a spreadsheet that accepts "add one to cell A1" as a single action.

## Practical example

A common production bug is a background worker that never stops because the stop flag is not visible. The example below shows both halves of the problem: the visibility fix, and the difference between a plain counter and an atomic one.

```java
import java.util.concurrent.atomic.AtomicInteger;

public class VisibilityAndRaces {
    // Without volatile, the JIT may hoist the read out of the loop: the worker can spin forever.
    static class StopFlag {
        private volatile boolean stop = false;
        void request() { stop = true; }
        boolean requested() { return stop; }
    }

    static int unsafeCounter = 0;
    static final AtomicInteger safeCounter = new AtomicInteger();

    public static void main(String[] args) throws InterruptedException {
        StopFlag flag = new StopFlag();
        Thread worker = new Thread(() -> {
            long spins = 0;
            while (!flag.requested()) spins++;
        });
        worker.start();
        Thread.sleep(100);
        flag.request();
        worker.join(2000);
        System.out.println("worker stopped after request: " + !worker.isAlive());

        int threads = 4, perThread = 1_000_000;
        Thread[] ts = new Thread[threads];
        for (int t = 0; t < threads; t++) {
            ts[t] = new Thread(() -> {
                for (int i = 0; i < perThread; i++) {
                    unsafeCounter++;
                    safeCounter.incrementAndGet();
                }
            });
            ts[t].start();
        }
        for (Thread t : ts) t.join();
        System.out.println("expected " + (threads * perThread));
        System.out.println("unsafe int counter: " + unsafeCounter);
        System.out.println("AtomicInteger counter: " + safeCounter.get());
    }
}
```

Run it with `java VisibilityAndRaces.java` (Java 11 or later runs single-file programs directly). On Java 17, this printed `worker stopped after request: true`, and the plain counter ended at 3,130,523 against an expected 4,000,000, while the atomic counter reached exactly 4,000,000. The unsafe number changes from run to run, which is the point: the bug is intermittent.

## Production-level code examples

A typical production pattern is a shared cache that is read often and written rarely. `ConcurrentHashMap.computeIfAbsent` gives an atomic check-and-insert for a single key, which avoids the race between `get` and `put`:

```java
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;

public final class PriceCache {
    private final ConcurrentHashMap<String, Double> prices = new ConcurrentHashMap<>();
    private final Function<String, Double> loader; // must be fast and must not call back into this map

    public PriceCache(Function<String, Double> loader) {
        this.loader = loader;
    }

    public double priceOf(String sku) {
        return prices.computeIfAbsent(sku, loader); // loader runs at most once per key while the mapping is absent
    }
}
```

The loader runs while the map holds a lock for that bin. A loader that performs a network call holds that lock for the call's duration, so use a timeout inside the loader, or load outside the map and use `putIfAbsent`. This example is a sketch: it does not evict entries or expire stale prices, and a production cache should use a library such as Caffeine that handles eviction.

## Trade-offs

- **volatile versus synchronized.** `volatile` is cheap and suits a single flag or a publication of an immutable object. `synchronized` costs more but protects several fields at once.
- **Atomic variables versus locks.** Atomics avoid blocking under low contention. Under high contention on one variable, the retry loop wastes CPU, and a lock may behave better.
- **ConcurrentHashMap versus a lock around HashMap.** The concurrent map scales across keys. A single global lock is simpler to reason about when every operation touches several keys.
- **Immutability versus copying.** Immutable objects need no locks but allocate more. The garbage collector is good at short-lived objects, so this trade-off usually favours immutability.

## Performance implications

- Contended locks cause threads to park and wake. Parking costs microseconds to milliseconds, which is large compared with the work inside a short critical section.
- False sharing happens when two threads write to different fields that share a cache line. Padding or separating hot fields removes the slowdown.
- Allocation rate matters as much as CPU. Measure with Java Flight Recorder before tuning collectors. The [HotSpot garbage collection tuning guide](https://docs.oracle.com/en/java/javase/17/gctuning/) covers the collector options for Java 17.
- Virtual threads ([JEP 444](https://openjdk.org/jeps/444), standard from Java 21) make blocking I/O cheap, but they do not remove the need for memory-model rules.

## Security considerations

- Shared mutable state is a common source of authorisation bugs: a check happens, another thread changes the state, and the action runs against stale data. Re-check inside the lock or the atomic update that performs the action.
- Publishing a mutable object through a non-volatile field can expose half-constructed state to another thread. Keep security-relevant objects immutable after construction.
- Thread dumps and heap dumps can contain secrets such as tokens in memory. Restrict access to them in production.

## Scalability considerations

- Throughput on a shared lock does not grow with more threads. Shard the state by key so that independent keys do not contend.
- Pools need bounds. An unbounded `Executors.newCachedThreadPool()` creates a thread per waiting task and can exhaust memory under a spike. [`Executors`](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/Executors.html) documents the bounded alternatives.
- Asynchronous composition with [`CompletableFuture`](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/CompletableFuture.html) lets a thread serve other work while waiting, but a blocking call inside a future callback still ties up a pool thread.

## Common mistakes

- **Believing that a flag without volatile will eventually be seen.** The JIT can make it never seen.
- **Using `volatile` for a counter.** Reads are visible, but `count++` still loses updates.
- **Calling a network or database operation inside `synchronized`.** Every other thread that needs the lock waits for the I/O.
- **Check-then-act on a concurrent collection.** `if (!map.containsKey(k)) map.put(k, v)` is a race. Use `putIfAbsent` or `computeIfAbsent`.
- **Calling `Thread.stop`.** It is deprecated because it can leave objects in an inconsistent state. Use an interrupt or a flag.

## Edge cases and failure scenarios

- **Deadlock through lock ordering.** Thread A locks X then Y, and thread B locks Y then X. Acquire locks in one global order, or use `tryLock` with a timeout.
- **Lost wake-up.** A thread checks a condition, is preempted, and the signal fires before it waits. Wait in a loop that re-checks the condition while holding the lock.
- **Interrupted status swallowed.** Catching `InterruptedException` and ignoring it hides cancellation. Restore the flag with `Thread.currentThread().interrupt()` or rethrow.
- **Stop-the-world pauses.** A long GC pause stalls every thread, including the one holding a lock, which lengthens lock hold times for everyone.
- **Starvation in a fair-ish lock.** A non-fair `ReentrantLock` can let a busy thread reacquire repeatedly. Use `new ReentrantLock(true)` only if the cost of fairness is acceptable.

## Debugging and troubleshooting

1. **Get a thread dump.** Run `jcmd <pid> Thread.print` three times, ten seconds apart. Threads that stay in the same state across dumps are the suspects.
2. **Find the owner.** In a dump, a `BLOCKED` thread shows `waiting to lock <0x...>`, and the owner shows `locked <0x...>`. Follow the address to the holder.
3. **Detect deadlocks.** `jcmd` and `jstack` report `Found one Java-level deadlock` automatically when they find a cycle.
4. **Record a profile.** Start Java Flight Recorder with `jcmd <pid> JFR.start duration=60s filename=app.jfr`, then open the file in JDK Mission Control. The lock and allocation views show contention and garbage pressure.
5. **Read the troubleshooting guide.** The [Java troubleshooting guide](https://docs.oracle.com/en/java/javase/17/troubleshoot/troubleshooting-guide.html) lists the tools and the output each one produces.

## Best practices

- Keep shared mutable state small, and document which lock or atomic protects it.
- Prefer immutable value objects and message passing over shared mutable objects.
- Never block while holding a lock. Copy data out of the critical section, then do the slow work.
- Use `java.util.concurrent` types (executors, queues, latches, concurrent maps) before writing your own synchronisation.
- Set timeouts on every lock acquisition and every outbound call.

## Frequently asked questions

**Is `synchronized` slow?** Uncontended, it is fast. Under contention, the cost is threads waiting. Keep critical sections short and measure contention before replacing it.

**Does `volatile` make an object's fields visible?** Only the reference is published. Fields written before the volatile write are visible after the volatile read, which is the reason the pattern is used for safe publication. Fields written after the volatile write are not covered.

**Is `HashMap` safe for reads only?** Yes, if no thread writes during the reads and the map was safely published, for example through a final field or a volatile reference.

**Which GC should I use?** For Java 17 server workloads, G1 is the default and fits most services. The [GC tuning guide](https://docs.oracle.com/en/java/javase/17/gctuning/) explains the trade-offs. Change the collector only after measurement.

## Interview questions

**Q: What does happens-before mean in Java, and which actions create it?**
If action A happens-before action B, B must see A's effects. Edges include program order, monitor unlock before a later lock, a volatile write before a later read, `Thread.start` before the started thread's actions, and a thread's actions before `join` returns. Without an edge, reordering can show stale state.

**Q: Why does ConcurrentHashMap scale better than a synchronized map, and what are its limits?**
It locks per bin and uses compare-and-set, so reads usually take no lock. Compound operations are still not atomic across calls, and `computeIfAbsent` holds a bin lock while its function runs, so a slow function blocks writers to that bin.

**Q: A service shows rising latency and threads in BLOCKED state. How do you find the cause?**
Take several thread dumps and find the monitor that many threads wait on and its owner. A lock held across a network or database call is the most common cause. Shorten the critical section, move the I/O out, and add timeouts.

## Practical assignment

1. Run the example and change `volatile` to nothing. Run it five times and record whether the worker stops. Restore `volatile` and explain the result using happens-before.
2. Replace `unsafeCounter` with a `synchronized` method and measure the time for 4 threads times 1 million increments. Then compare with `AtomicInteger`. Explain the difference.
3. Write a bank transfer between two accounts using a fixed lock order. Then write a version that locks in the order the caller passes, and show a deadlock with two threads transferring in opposite directions.
4. Start a small program that sleeps while holding a lock. Take a thread dump with `jcmd`, find the `BLOCKED` thread and its owner.

## Revision notes

- The Java Memory Model defines visibility through happens-before, not through timing.
- Happens-before edges: program order, unlock→lock, volatile write→read, `start`, `join`.
- `volatile`: visibility and ordering for single reads and writes. Not atomic compound operations.
- `AtomicInteger` and friends: lock-free compare-and-set for one variable.
- `synchronized` and `ReentrantLock`: mutual exclusion and visibility for several fields together.
- Never do I/O inside a lock. Use `computeIfAbsent` carefully.
- Diagnose with thread dumps (`jcmd Thread.print`), Java Flight Recorder, and the troubleshooting guide.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
