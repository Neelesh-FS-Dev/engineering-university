---
id: L012
slug: api-design-errors-and-rate-limiting
module: api-backend-architecture
order: 1
day: 13
title: "API design: resources, errors, versioning and rate limiting"
summary: "How to design HTTP APIs that clients can use safely: resource modelling, correct status codes and error bodies, idempotent writes, versioning, and token-bucket rate limits with honest Retry-After responses."
difficulty: intermediate
prerequisites: [L001, L009, L010]
tags: [api, rest, http, errors, versioning, rate-limiting, idempotency, openapi]
related: [L007, L009, L010]
status: drafted
quiz:
  - question: "A client sends POST /payments and gets no response because of a timeout. Which design choice lets it retry safely?"
    options:
      - "Return 200 for every request."
      - "Accept an Idempotency-Key header so the server can recognise the retry."
      - "Use GET instead of POST."
      - "Disable timeouts."
    answer: 1
    explanation: "A timeout does not reveal whether the server acted. An idempotency key lets the server return the original result for a repeated request."
  - question: "Which status code tells a client it sent too many requests and when to try again?"
    options:
      - "400 Bad Request"
      - "401 Unauthorized"
      - "429 Too Many Requests, with a Retry-After header"
      - "503 Service Unavailable only"
    answer: 2
    explanation: "429 signals rate limiting. Retry-After tells the client how long to wait. 503 is for server overload or maintenance, and it can also carry Retry-After."
  - question: "What does a token bucket allow that a fixed window counter does not?"
    options:
      - "Unlimited requests."
      - "Short bursts up to the bucket capacity while still capping the sustained rate."
      - "Exact counting across every server without shared state."
      - "Requests with no key."
    answer: 1
    explanation: "A token bucket refills smoothly, so a client that was idle can burst up to capacity, and the sustained rate is bounded by the refill rate. A fixed window can let double the limit through at the window boundary."
interview:
  - question: "How do you decide between REST, GraphQL and gRPC for a new API?"
    level: intermediate
    answer: "Start from the clients and the kind of traffic. REST over HTTP suits public and cacheable resources, with broad tooling and HTTP caching for GET. GraphQL suits clients that need to shape responses and combine many resources in one round trip, such as mobile screens, at the cost of harder caching, query cost control and authorisation per field. gRPC suits internal service-to-service calls where strongly typed contracts, streaming and low overhead matter, and it is less convenient from browsers. Often the answer is REST at the edge and gRPC between services."
    signal_source: author
    follow_ups:
      - "How do you stop a GraphQL client from requesting an expensive query?"
      - "Why is HTTP caching easier with REST GET than with GraphQL POST?"
  - question: "Design the error contract for a public API."
    level: intermediate
    answer: "Use correct status codes so that generic HTTP tooling behaves: 400 for malformed input, 401 for missing or invalid credentials, 403 for a valid identity without permission, 404 for missing resources (and for resources the caller may not see), 409 for conflicts, 422 for semantic validation failures, 429 for rate limits and 5xx for server faults. The body should follow a stable format, such as Problem Details (RFC 9457), with a type URI, a title, a status, a detail message for the developer, and a request ID for support. Never include stack traces or internal table names. Clients should be able to switch on the type, not parse the message."
    signal_source: author
    follow_ups:
      - "Why return 404 instead of 403 for another user's resource?"
      - "How do you change an error format without breaking clients?"
  - question: "How do you version a public API that has to change a field's meaning?"
    level: advanced
    answer: "Changing the meaning of an existing field breaks clients silently, so it needs a new version. Options are a version in the path (/v2/), a version header, or a media type version. Additive changes (new optional fields, new endpoints) need no version if clients ignore unknown fields. Keep old versions running for a published deprecation window, announce it with a Deprecation or Sunset header, measure which clients still call the old version, and contact the owners of the remaining traffic before removal."
    signal_source: author
    follow_ups:
      - "What makes a change backward compatible?"
      - "How would you test compatibility across versions?"
references:
  - title: "RFC 9110: HTTP Semantics"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc9110
    type: rfc
    difficulty: advanced
    why: "The meaning of methods, status codes and Retry-After, which the design rules rely on."
  - title: "RFC 9457: Problem Details for HTTP APIs"
    source: IETF
    url: https://www.rfc-editor.org/rfc/rfc9457
    type: rfc
    difficulty: intermediate
    why: "The standard error body format used in the lesson."
  - title: "Idempotent requests"
    source: Stripe
    url: https://docs.stripe.com/api/idempotent_requests
    type: official-docs
    difficulty: intermediate
    why: "A production description of the Idempotency-Key pattern and how retries are matched."
  - title: "RateLimit header fields for HTTP (IETF draft)"
    source: IETF HTTP API working group
    url: https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/
    type: spec
    difficulty: advanced
    why: "Standard names for rate limit quota and reset headers. It is a draft, so check its status before relying on it."
  - title: "OpenAPI Specification (latest)"
    source: OpenAPI Initiative
    url: https://spec.openapis.org/oas/latest.html
    type: spec
    difficulty: intermediate
    why: "The standard description format for HTTP APIs, used for generated clients and contract tests."
  - title: "What is gRPC?"
    source: gRPC
    url: https://grpc.io/docs/what-is-grpc/
    type: official-docs
    difficulty: beginner
    why: "The service-to-service RPC model, with its strongly typed contracts and streaming."
  - title: "GraphQL Specification"
    source: GraphQL Foundation
    url: https://spec.graphql.org/
    type: spec
    difficulty: intermediate
    why: "The query language and execution model that the trade-offs in the lesson refer to."
  - title: "Google Cloud API design guide"
    source: Google
    url: https://cloud.google.com/apis/design
    type: article
    difficulty: intermediate
    why: "A detailed, widely used guide to resource naming, methods, errors and versioning."
---

## What is it

An API is a contract between a provider and its callers. A good HTTP API names resources clearly, uses the standard meanings of methods and status codes, returns errors that callers can act on, and changes in ways that do not surprise existing clients. REST is the common style: resources are identified by URLs, and standard methods act on them. The contract matters more than the style: an API that is simple to call correctly and hard to call incorrectly is the goal.

## Why does it exist

Every API is a shared dependency. Its clients are written by people who cannot see your code, may be on unreliable networks, and may retry automatically. Clear semantics let them handle failures correctly. Unclear semantics produce duplicated charges, silent data loss and integrations that break on the next release. Rate limits exist for the same reason: one client must not be able to starve the others.

## Prerequisites

- You should know the HTTP request and response model and the standard methods ([Lesson L001](/learn/networking-browser/from-url-to-rendered-page)).
- You should know pagination and query cost from [Lesson L009](/learn/indexing-query/b-tree-indexes-and-query-plans).
- You should understand idempotency from [Lesson L010](/learn/transactions-locking/isolation-locking-and-idempotency).

## How it works internally

**Resources and methods.** A resource is a noun with a stable identifier, such as `/orders/42`. The standard methods have defined semantics in [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110). `GET` is safe and cacheable. `PUT` replaces a resource and is idempotent. `PATCH` changes part of a resource and is not necessarily idempotent. `DELETE` removes it and is idempotent in effect. `POST` creates a resource or triggers an action and is not idempotent by default.

**Status codes.** Status codes carry the meaning, and clients and proxies rely on them. Use 2xx for success (`201 Created` with a `Location` header for creation), 3xx for redirects, 4xx for client errors and 5xx for server faults. A 200 with an error in the body breaks monitoring and retry logic.

**Error bodies.** [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) defines a Problem Details format: a JSON object with `type`, `title`, `status`, `detail`, and optional extension fields. A stable `type` lets clients branch on the error without parsing text.

**Idempotent writes.** A `PUT` with the full representation is idempotent by definition. A `POST` that creates a resource needs an `Idempotency-Key` header to be retried safely. The server stores the key and the response for a retention window. Stripe's documentation describes the pattern in [its idempotent requests reference](https://docs.stripe.com/api/idempotent_requests).

**Pagination.** Lesson L009 covers keyset pagination and its cost. The API should return an opaque cursor, a page size limit with a documented maximum, and no total count unless it is cheap to compute.

**Rate limiting.** A token bucket holds up to `capacity` tokens and refills at a fixed rate. Each request spends a token. The bucket allows bursts up to its capacity while bounding the sustained rate. The implementation in this project is `src/lib/rate-limit.ts`. When a request is denied, the response is `429 Too Many Requests` with a `Retry-After` header that gives the wait in seconds. The [IETF draft for rate limit headers](https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/) describes standard header names for limits and remaining quota.

**Versioning.** A breaking change is one that makes a previously valid request fail or changes the meaning of a response field. Additive changes, such as new optional fields, are compatible if clients ignore unknown fields. The rules for what counts as compatible are an agreement between provider and consumers, and they should be written down.

## Step-by-step execution flow

A client creates an order through `POST /orders` with an `Idempotency-Key`.

1. The gateway checks the token bucket for the client's API key. If it is empty, the gateway returns `429` with `Retry-After` and stops.
2. The server validates the body. Malformed JSON returns `400`. A valid body with a business rule violation, such as an empty cart, returns `422` with a Problem Details body.
3. The server looks up the idempotency key. If a stored response exists for the same request fingerprint, it returns that response.
4. Otherwise it creates the order and the key record in one transaction, and returns `201 Created` with a `Location: /orders/{id}` header.
5. A retry after a lost response finds the key and returns the same `201` without creating a second order.

## Architecture

```mermaid
flowchart LR
  C[Client] --> G[API gateway: TLS, auth, rate limit]
  G -->|429 + Retry-After| C
  G --> S[Orders service: validation, idempotency, business rules]
  S --> DB[(Database: orders, idempotency keys)]
  S -->|Problem Details on error| C
```

The gateway enforces coarse limits and authentication. The service enforces the rules that depend on business data.

## Real-world analogy

A post office counter. The clerk checks your form (validation), tells you exactly why a form was rejected and which box to fix (error contract), gives you a receipt number you can quote later (idempotency and resource identifiers), and asks you to wait a set time before returning when the queue is too long (rate limiting with Retry-After). Clear rules make the queue move; vague refusals make people push harder.

## Practical example

The token bucket below limits each API key to a burst of 10 requests and a sustained rate of 5 per second. It is tested with a fake clock so that the timing is deterministic.

```ts
import { createTokenBucket } from '@/lib/rate-limit';

const limiter = createTokenBucket({ capacity: 10, refillPerSecond: 5 });

export function rateLimit(req: Request): Response | null {
  const key = req.headers.get('x-api-key') ?? 'anonymous';
  const result = limiter.take(key);
  if (result.allowed) return null;
  return new Response(
    JSON.stringify({
      type: 'https://api.example.com/problems/rate-limited',
      title: 'Too many requests',
      status: 429,
      detail: 'Retry after the indicated number of seconds.',
    }),
    {
      status: 429,
      headers: {
        'content-type': 'application/problem+json',
        'retry-after': String(Math.ceil(result.retryAfterMs / 1000)),
      },
    },
  );
}
```

The limiter in this example is in process memory. With several server instances, each instance keeps its own bucket, so a client can get up to N times the limit. A shared deployment stores buckets in Redis, updated by a Lua script so that the read and the write are atomic (see [Lesson L011](/learn/redis-caching/redis-caching-strategies-and-stampedes)).

## Production-level code examples

A Problem Details helper that keeps the error format in one place, so that every endpoint returns the same shape:

```ts
export class ApiProblem extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500,
    readonly type: string,
    readonly title: string,
    readonly detail: string,
  ) {
    super(title);
  }
}

export function toResponse(err: unknown, requestId: string): Response {
  const problem = err instanceof ApiProblem
    ? err
    : new ApiProblem(500, 'https://api.example.com/problems/internal', 'Internal error', 'An unexpected error occurred.');
  if (problem.status === 500) console.error({ requestId, err }); // full detail goes to logs, not the client
  return new Response(
    JSON.stringify({ type: problem.type, title: problem.title, status: problem.status, detail: problem.detail, requestId }),
    { status: problem.status, headers: { 'content-type': 'application/problem+json' } },
  );
}
```

Two rules are visible in the code: unknown errors become a generic 500 with the internal message kept in the logs, and every response includes a `requestId` so support can find the log entry.

## Trade-offs

- **REST versus GraphQL.** REST is simpler to cache and secure per endpoint. GraphQL reduces round trips for complex screens, but query cost and per-field authorisation need extra machinery.
- **Path versioning versus header versioning.** Path versions are visible and easy to route. Header versions keep URLs stable but are easier to miss in testing.
- **Strict validation versus tolerance.** Rejecting unknown fields protects against typos but breaks clients that send newer fields. Most public APIs ignore unknown fields in requests and document that.
- **Token bucket versus fixed window.** A fixed window is simpler to store, but it allows double the limit across a window boundary. A token bucket smooths traffic, at a small cost in state per key.

## Performance implications

- HTTP caching (`Cache-Control`, `ETag`) removes whole requests for `GET` resources. Design resources so that they are cacheable where the data allows.
- Compression (gzip, brotli) reduces transfer time for large JSON bodies. Most platforms enable it at the edge.
- Avoid N+1 patterns in list endpoints. Load related rows in one query, or use `include` options with a bound.
- Rate limit checks run on every request. Keep them to one fast lookup, such as a Redis script, and avoid calling the database for them.

## Security considerations

- Authenticate every request and authorise every resource, as Lesson L007 explains. A rate limit does not replace authorisation.
- Rate limit by identity (API key or user) and by IP for unauthenticated routes. Limit login and password reset more strictly.
- Return `404` for resources the caller may not see, so that the API does not reveal which identifiers exist.
- Do not put secrets in URLs. They appear in logs, proxies and browser history.
- Validate every input against a schema, including sizes and formats. Reject oversized bodies before parsing them.

## Scalability considerations

- Stateless servers behind a load balancer scale horizontally. Keep request-scoped state out of the process.
- Shared rate limiting state should be a fast store with atomic operations, such as Redis.
- Pagination and filtering bound the work per request. A single request must not be able to scan the whole table.
- Publish an OpenAPI description ([the OpenAPI specification](https://spec.openapis.org/oas/latest.html)) so that clients and tests are generated from one source.

## Common mistakes

- **Using 200 for errors.** Monitoring and retries break.
- **Using POST for everything.** Caches, retries and intermediaries cannot reason about it.
- **Exposing internal IDs and table names in error messages.** It leaks structure to attackers.
- **Changing a field's meaning without a version.** Clients break without warning.
- **Retrying 429 immediately.** The client must honour `Retry-After`, or the limit gets worse.
- **Returning unbounded lists.** A single request can exhaust memory and time.

## Edge cases and failure scenarios

- **Retry storm after an outage.** Thousands of clients retry at once. Exponential backoff with jitter on the client, and a 503 with `Retry-After` on the server, spread the load.
- **Idempotency key reused with a different body.** Return an error, not the stored response for the other request.
- **Clock skew and Retry-After.** The header allows a delay in seconds or a date. Clients should prefer seconds, because the date depends on their clock.
- **Partial failure in a batch endpoint.** Decide whether the batch is atomic. If not, return a per-item result with status for each item.
- **Rate limit state lost on restart.** In-memory buckets reset. Acceptable for a soft limit; not acceptable for a billing limit.

## Debugging and troubleshooting

1. **Check the status code distribution.** A sudden rise in 429 or 5xx points to a limit change or a deploy.
2. **Read the request ID.** Every error should carry one. Search the logs with it to see the full path.
3. **Replay the request.** Use `curl -i` with the same headers and body to see the exact response, including `Retry-After`.
4. **Trace limits per client.** Log the key and the remaining tokens for denied requests, without logging the key itself.
5. **Test the contract.** Run the OpenAPI conformance tests in CI so that a changed field name is caught before release.

## Best practices

- Model resources as nouns, use the standard methods, and return correct status codes.
- Use Problem Details for errors with a stable `type` per error kind.
- Require an `Idempotency-Key` on every non-idempotent write that a client may retry.
- Use opaque cursors and bounded page sizes for lists.
- Rate limit with a token bucket, return `429` with `Retry-After`, and document the limits.
- Version breaking changes, announce deprecations with a `Sunset` date, and measure usage of old versions.
- Keep the OpenAPI description and the tests in step.

## Frequently asked questions

**Is REST still relevant?** Yes. It is the most widely understood style for public HTTP APIs and it works well with caches and gateways.

**Should I use PATCH or PUT?** PUT replaces the whole resource and is idempotent. PATCH changes parts of it. Use PATCH with a clear merge rule, such as JSON Merge Patch, and document it.

**How many requests per second should a limit allow?** It depends on the cost of the operation and the client's needs. Start from measured capacity and per-client usage, then publish the number.

**Should errors include a stack trace?** Never in production responses. Keep stack traces in logs.

## Interview questions

**Q: How do you choose between REST, GraphQL and gRPC?**
REST for public, cacheable resources with broad tooling. GraphQL for clients that need flexible shapes across many resources, with extra work on query cost and authorisation. gRPC for internal service calls with strongly typed contracts and streaming.

**Q: Design the error contract for a public API.**
Use correct status codes, a Problem Details body with a stable `type`, a developer-facing `detail`, and a request ID. Never expose stack traces or internal identifiers. Return `404` for resources the caller cannot see.

**Q: How do you version an API that must change a field's meaning?**
Create a new version, run both in parallel for a published deprecation window, announce the sunset date with headers, measure the remaining callers, and contact them before removal. Additive changes do not need a new version.

## Practical assignment

1. Run `npx vitest run tests/rate-limit.test.ts`. Add a test that two different API keys do not share tokens, and one that a request costing five tokens is denied when only four remain.
2. Build a small HTTP server with `POST /orders` that honours an `Idempotency-Key` header. Send the same request twice and confirm one order exists.
3. Write an OpenAPI description for three endpoints and generate a client or a set of contract tests from it.
4. Design the error responses for a payment endpoint for at least six failure cases, and justify each status code.

## Revision notes

- Resources are nouns; methods have defined semantics (RFC 9110).
- Status codes carry meaning: 2xx success, 4xx client error, 5xx server fault, 429 for rate limits.
- Errors: Problem Details (RFC 9457) with a stable `type`, and a request ID.
- POST needs an Idempotency-Key to be retried safely.
- Lists use opaque cursors and bounded page sizes.
- Token bucket: bursts up to capacity, sustained rate bounded by refill. Return 429 with Retry-After.
- Breaking changes need a new version and a deprecation window.
- Authenticate and authorise every request. Rate limits are not access control.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
