---
id: S152
title: "Video transcoding produces two copies of every output after the worker restarts mid-job"
difficulty: intermediate
module: aws-cloud
scale_assumptions: "Hypothetical: a queue-driven transcoding service with workers on spot capacity that restart without warning; each job produces five renditions; about 4,000 jobs a day. Numbers are for this exercise. Not run against a cloud provider; the behaviour is described in general terms."
status: drafted
---

## Problem

Workers on interruptible capacity are stopped mid-job. The queue redelivers the job, the new worker writes renditions again, and storage holds duplicates. Some players pick the wrong copy.

## Constraints

- One output per rendition per job.
- Workers can be interrupted at any time.
- Output must be complete before it is published.

## Naive approach

Write outputs directly to their final names.

## Why it fails

A partial output from the interrupted worker sits under the final name. The retry overwrites it or writes a second copy under another name.

## Possible solutions

1. **Write to a temporary location and publish by rename or copy-on-complete**, so readers see only finished files.
2. **Deterministic output names** derived from the job ID and rendition, so a retry writes the same key and overwrites with identical content.
3. **Claim the job** with a lease, renewed while working, so two workers do not process it at once.
4. **Checkpoint** progress per rendition so a retry skips renditions already complete.

Use options 1 and 2 for correctness, option 3 for concurrency, and option 4 for speed.

## Recommended architecture

- Output keys: `jobs/{jobId}/{rendition}.mp4`, written to a temporary prefix first.
- A completion record per rendition with a checksum.
- A lease on the job; a worker that loses its lease stops and does not publish.

## Execution flow

1. A worker takes the job's lease and transcodes the first rendition to a temporary key.
2. When complete, it records the checksum and publishes the file under its final key.
3. If the worker is interrupted, the redelivered job skips published renditions and redoes the rest.

## Trade-offs

- Temporary prefixes need cleanup for abandoned work.
- Leases need renewal; a too-short lease causes duplicate work, and a too-long one delays recovery.

## Edge cases

- **Two workers finish the same rendition** after a lease expiry: deterministic keys and identical content make the second write harmless.
- **Interruption signals** from the platform give a short window to stop cleanly; use them when available.

## Failure recovery

- A job stuck in progress is re-queued after its lease expires; its completed renditions are kept.

## Testing strategy

- Kill a worker after two of five renditions; assert the retry publishes exactly five outputs.
- Assert no partial file is readable under a final key.

## Interview cross-questions

1. Why write to a temporary name first? (Answer: readers must never see a half-written file.)
2. Why deterministic keys? (Answer: a retry then overwrites the same object, not creating a copy.)
3. What does a lease prevent? (Answer: two workers processing the same job at the same time.)
