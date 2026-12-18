---
id: S030
title: "A worker thread keeps running after shutdown is requested"
difficulty: advanced
module: java-jvm
scale_assumptions: "Hypothetical: a background consumer thread polls a queue in a loop; shutdown is requested by setting a boolean flag from another thread; the process should exit within five seconds. Numbers are for this exercise."
status: drafted
---

## Problem

On deploy, the shutdown code sets `running = false`. The consumer thread does not stop, and the platform kills the process after the grace period. Sometimes messages are half-processed.

## Constraints

- The consumer must stop within five seconds of the request.
- It must finish the message it is processing.
- The mechanism must not add per-message cost.

## Naive approach

```java
private boolean running = true;
void run() { while (running) { process(queue.take()); } }
void stop() { running = false; }
```

## Why it fails

Without `volatile` or synchronisation, the JIT compiler may read `running` once and keep it in a register. The loop never sees the write. The [visibility demo in Lesson L004](/learn/java-jvm/jvm-memory-model-and-concurrency) compares a stop flag with and without `volatile`.

## Possible solutions

1. **`volatile boolean running`.** The write is visible to the consumer thread, so the loop exits at the next check.
2. **Interrupt the thread** and handle `InterruptedException` in `queue.take()`, so a blocked consumer wakes up.
3. **An executor with `shutdownNow()`**, which interrupts workers and returns pending tasks.

Use option 2 with option 1: volatile makes the flag visible, and interruption wakes a thread blocked on the queue.

## Recommended architecture

- Consumer loop checks a volatile flag and treats interruption as a stop signal.
- Shutdown sets the flag, interrupts the thread, and waits with a timeout for the current message to finish.
- The message in progress is either completed or returned to the queue.

## Execution flow

1. Shutdown sets the flag and interrupts the consumer.
2. A consumer blocked in `take()` throws `InterruptedException`, and the loop exits.
3. A consumer processing a message finishes it, sees the flag at the next iteration, and exits.

## Trade-offs

- A volatile read per loop is cheap; a lock would cost more.
- Interruption must be handled everywhere the thread blocks, or the thread may ignore it.

## Edge cases

- **Message processing that never returns.** The shutdown timeout expires; log the message ID so it can be retried.
- **Interrupt flag cleared** by a library that swallows `InterruptedException`. Restore the flag with `Thread.currentThread().interrupt()`.

## Failure recovery

- A message that was in progress at shutdown must be redelivered by the queue; the consumer must be idempotent ([Lesson L016](/learn/microservices-events/kafka-partitions-and-idempotent-consumers)).

## Testing strategy

- Start a consumer on an empty queue, call stop, and assert it terminates within one second.
- Start with a message that takes 500 ms, call stop, and assert the message completes and the thread exits.

## Interview cross-questions

1. Why can the loop never end without volatile? (Answer: without a happens-before relationship, the compiler may hoist the read out of the loop.)
2. Why interrupt as well as set a flag? (Answer: the flag is checked between messages; interruption wakes a thread blocked waiting for a message.)
3. What should happen to the message in progress? (Answer: it finishes if possible; otherwise it is redelivered and handled idempotently.)
