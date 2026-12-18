---
id: S028
title: "Large file uploads exhaust memory because the framework buffers each body"
difficulty: intermediate
module: backend-frameworks
scale_assumptions: "Hypothetical: uploads up to 500 MB; 40 concurrent uploads at peak; each instance has 2 GB of memory and runs one process. Numbers are for this exercise."
status: drafted
---

## Problem

Uploads buffer the entire request body in memory before the handler runs. Forty concurrent 500 MB uploads need 20 GB, and the instance is killed by the operating system.

## Constraints

- Uploads up to 500 MB must work.
- Memory must not scale with the number of concurrent uploads times the file size.
- The size limit must be enforced before the body is accepted, not after.

## Naive approach

Use a body parser that reads the body into a buffer, and check the size afterwards.

## Why it fails

The whole body is in memory before any check runs. A client can also send a body with no `Content-Length` and keep the buffer growing.

## Possible solutions

1. **Stream the body to storage** as it arrives, without buffering it in the application. The request is piped to a file or object store, counting bytes.
2. **Enforce the limit with a stream counter** that destroys the request when the byte count passes the maximum, and returns 413. Lesson L003 shows this with a pipeline and a limit.
3. **Direct upload to storage** with a presigned URL, as in [Lesson L020](/learn/aws-cloud/aws-cloud-architecture-and-terraform). The application never sees the bytes.

Use option 3 when the storage supports it. Use option 1 with option 2 when the file must pass through the application.

## Recommended architecture

- Upload endpoint streams to object storage with a size counter, or issues a presigned POST.
- A maximum body size at the reverse proxy as the first line of defence.
- Concurrency limit per instance for upload handlers.

## Execution flow

1. Client starts the upload; the proxy rejects bodies above the limit with 413 before they reach the app.
2. The app streams the body to storage, counting bytes; memory stays at a small buffer per upload.
3. On completion, the app records the object and returns 201.

## Trade-offs

- Streaming makes validation harder: content checks must run on the stored object afterwards.
- Direct uploads move trust to a signed policy, which must be correct.

## Edge cases

- **Client aborts midway.** The partial object must be deleted; use a multipart upload that can be aborted.
- **Missing `Content-Length`.** The stream counter still enforces the limit.

## Failure recovery

- Incomplete multipart uploads are cleaned up by a lifecycle rule on the bucket.

## Testing strategy

- Upload a 600 MB file and assert 413 with memory staying flat during the attempt.
- Run 40 concurrent 100 MB uploads and assert peak memory stays under 300 MB.

## Interview cross-questions

1. Why is checking the size after buffering too late? (Answer: the memory is already spent.)
2. What does the proxy limit add if the app also checks? (Answer: it rejects oversized bodies before any application code runs.)
3. Why clean up aborted multipart uploads? (Answer: partial objects keep costing storage.)
