---
id: S027
title: "A CSV export of two gigabytes crashes the server with out-of-memory"
difficulty: intermediate
module: backend-frameworks
scale_assumptions: "Hypothetical: an export of 12 million rows, about 2 GB as CSV; the server has 1 GB of memory per instance; the export runs for many customers each day. Numbers are for this exercise."
status: drafted
---

## Problem

The export endpoint builds the whole CSV as a string, then sends it. Large exports crash the process with out-of-memory, and the load balancer retries the request on another instance, which crashes too.

## Constraints

- Memory use must not grow with export size.
- The customer must see progress or at least a download that starts quickly.
- Exports must stop cleanly when the customer disconnects.

## Naive approach

```ts
const rows = await db.query('SELECT * FROM orders');
const csv = rows.map(toCsvLine).join('\n');
res.send(csv);
```

## Why it fails

The query result, the array of lines, and the joined string all exist in memory at once. Memory is proportional to the export size, and the string is held twice while it is built.

## Possible solutions

1. **Stream from the database.** Read rows in batches with a cursor, write each batch to the response, and respect backpressure so memory stays bounded. Node's [stream documentation](https://nodejs.org/api/stream.html) covers the pattern, and [Lesson L003](/learn/backend-frameworks/node-runtime-streams-and-backpressure) demonstrates it with a limit of 413 for uploads.
2. **Background job** that writes the file to object storage, then emails a link. Suits very large exports.
3. **Pagination on the client** with keyset cursors, if the consumer can handle many requests.

Use option 1 for typical sizes and option 2 for the largest. Option 3 fits API consumers.

## Recommended architecture

- Export endpoint pipes a database cursor through a CSV transform into the response.
- Response headers set `Content-Type` and `Content-Disposition` before the first row.
- Requests above a size threshold are routed to the background job.

## Execution flow

1. The client requests the export; the server starts the response immediately.
2. Batches of 1,000 rows flow through the transform and into the socket, pausing when the socket buffer is full.
3. If the client disconnects, the cursor is closed and the query stops.

## Trade-offs

- Streaming sends a partial file if the query fails midway; include a final status line or use a job for guaranteed completeness.
- A cursor holds a database transaction open; keep exports on a replica where possible.

## Edge cases

- **Values with commas, quotes or newlines.** Escape per RFC 4180 in the CSV transform.
- **Very wide rows** make batches large; size batches by bytes, not only by count.

## Failure recovery

- The job path records a checksum and row count, so a partial file is never presented as complete.

## Testing strategy

- Export 2 million rows and assert peak memory stays under 200 MB.
- Disconnect after one second and assert the database cursor is closed.
- Check escaping with a fixture containing quotes, commas and newlines.

## Interview cross-questions

1. What does backpressure protect against here? (Answer: a fast producer filling memory when the slow client cannot keep up.)
2. Why set headers before the first row? (Answer: the response starts streaming immediately and the browser knows the file type.)
3. When do you move an export to a job? (Answer: when it is too large or slow for a single request, or when it must be complete before delivery.)
