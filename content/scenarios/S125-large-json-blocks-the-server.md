---
id: S125
title: "A single request with a 40 MB JSON body freezes the API for every other user for two seconds"
difficulty: intermediate
module: js-ts-internals
scale_assumptions: "Hypothetical: an API accepts JSON bodies up to 50 MB; parsing a 40 MB body takes about 2 seconds on the main thread; the service handles 600 requests per second. Numbers are for this exercise."
status: drafted
---

## Problem

Large JSON imports from one client block the event loop while they are parsed. Other requests queue behind the parse, and timeouts appear across unrelated endpoints.

## Constraints

- Other users must not see latency from one large request.
- Legitimate large imports must still work.
- Limits must be enforced before parsing.

## Naive approach

Raise the body size limit so the import works.

## Why it fails

A bigger limit allows longer blocking parses. It also gives an attacker a cheap way to stall the service.

## Possible solutions

1. **Lower the default limit** for JSON and set a higher limit only on the import route, enforced before parsing ([Scenario S028](/scenarios/S028)).
2. **Stream the import** with an incremental parser, processing records as they arrive, so the work is spread out and memory is bounded.
3. **Move the import to a job**: accept the file to storage, then parse it in a worker, outside the request path ([Lesson L003](/learn/backend-frameworks/node-runtime-streams-and-backpressure) covers streams and backpressure).
4. **Parse in a worker thread** if the work must stay in the service.

Use options 1 and 3 together. Option 2 is useful when records can be processed independently.

## Recommended architecture

- Default JSON limit of 100 KB at the proxy and the app.
- Import route accepts a file upload with its own limit and returns 202.
- A worker streams the file, validates records, and writes them in batches.

## Execution flow

1. The client uploads the file; the server stores it and returns 202 with a job ID.
2. A worker reads the file as a stream, parses records one at a time, and writes batches.
3. The client polls the job status until it finishes.

## Trade-offs

- Asynchronous imports need status polling and a way to report row-level errors.
- Streaming parsers are more complex than a single parse call.

## Edge cases

- **Malformed JSON** partway through must fail the job with the position, not corrupt earlier batches.
- **Duplicate records** across imports are handled by the write path's idempotency.

## Failure recovery

- A failed job resumes from its last committed batch.

## Testing strategy

- Send a 40 MB body to the default route; assert 413 before parsing.
- Measure event loop delay during an import job; assert it stays under the target.

## Interview cross-questions

1. Why does parsing block? (Answer: JSON parsing is synchronous CPU work on the main thread.)
2. Why enforce limits before parsing? (Answer: after parsing, the memory and time are already spent.)
3. When is streaming worth it? (Answer: when the data is large and records can be processed independently.)
