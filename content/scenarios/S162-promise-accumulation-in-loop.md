---
id: S162
title: "A background job's memory climbs to 3 GB over a night because each batch appends to an array that is never cleared"
difficulty: beginner
module: js-ts-internals
scale_assumptions: "Hypothetical: a Node job processes 2 million records in batches of 1,000; each batch's results are pushed into one shared array; the process has a 1 GB memory limit. Numbers are for this exercise."
status: drafted
---

## Problem

The job works for small inputs and crashes on large ones. The memory profile climbs steadily, because a shared array keeps every result after the batch that produced it has been written.

## Constraints

- Memory must stay bounded regardless of input size.
- Results must still be written completely.
- The fix should be small.

## Naive approach

Increase the memory limit.

## Why it fails

The limit is reached again as the input grows. The array holds data the job no longer needs.

## Possible solutions

1. **Write each batch as it is processed** and discard its results, so only the current batch is in memory.
2. **Stream the input** so records are read incrementally, as in [Lesson L003](/learn/backend-frameworks/node-runtime-streams-and-backpressure).
3. **Bound any accumulation** with a size limit that forces a flush.

Use options 1 and 2 together. Option 3 is a guard for accumulations that cannot be avoided.

## Recommended architecture

- Read the input as a stream of records.
- Process and write batches inside the loop.
- Keep only counters and the last checkpoint between batches.

## Execution flow

1. The reader yields 1,000 records; they are processed and written.
2. The results are dropped; the checkpoint records the last processed key.
3. Memory returns to a steady level between batches.

## Trade-offs

- Writing per batch makes the job more sensitive to write errors; retries are per batch.
- Checkpoints add a write per batch.

## Edge cases

- **A failed batch** should be retried or recorded, not silently lost.
- **Outputs that must be sorted** cannot be fully streamed; use an external sort or a database.

## Failure recovery

- The checkpoint lets the job resume after a crash without reprocessing finished batches.

## Testing strategy

- Run the job on 2 million synthetic records; assert the heap stays flat after warm-up.
- Kill the job mid-run and assert the restart resumes from the checkpoint.

## Interview cross-questions

1. Why does an array grow forever here? (Answer: it holds a reference to every result, so the garbage collector cannot free them.)
2. What is the benefit of streaming? (Answer: only a small part of the input is in memory at any moment.)
3. Why checkpoint? (Answer: a restart should not repeat completed work.)
