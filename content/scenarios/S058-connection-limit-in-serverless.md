---
id: S058
title: "Serverless functions open thousands of database connections during a traffic spike"
difficulty: intermediate
module: aws-cloud
scale_assumptions: "Hypothetical: serverless functions with one database connection each; concurrency rises from 20 to 3,000 in a minute during a sale; the database accepts 500 connections. Numbers are for this exercise. Not run against AWS; behaviour is described from general serverless patterns."
status: drafted
---

## Problem

A sale drives function concurrency up. Each function instance opens its own database connection, and the database refuses new connections. Requests fail even though the database's CPU is low.

## Constraints

- The database limit must hold.
- Function cold starts must not become slower than needed.
- Requests should fail gracefully when capacity is exhausted.

## Naive approach

Open a connection at the start of each invocation and close it at the end.

## Why it fails

Opening a database connection is expensive, and each concurrent function holds one for its whole life. Three thousand functions need three thousand connections regardless of how little work each does.

## Possible solutions

1. **Connection pooler** between functions and the database, which multiplexes many client connections onto a few server connections. Amazon RDS Proxy and PgBouncer both do this.
2. **Reuse connections** across warm invocations, held in module scope, so each instance keeps one connection instead of opening one per request.
3. **Limit function concurrency** for the function that talks to the database, so excess requests queue at the platform rather than fail at the database.

Use option 1 as the main fix, with option 2 to reduce churn and option 3 to bound the total.

## Recommended architecture

- Functions connect through the pooler, not directly.
- Reserved concurrency for the database-facing function, set below the pooler's capacity.
- Queue or retry for requests rejected by the concurrency limit, with idempotency for writes.

## Execution flow

1. The sale starts; concurrency climbs toward the reserved limit.
2. The pooler accepts client connections and shares a fixed number of server connections.
3. Excess invocations wait in the platform queue; the database never sees more than its budget.

## Trade-offs

- A pooler adds a hop and a cost.
- Transaction pooling has the same session-state caveats as in [Scenario S051](/scenarios/S051).

## Edge cases

- **Warm instances holding connections** after traffic falls; idle timeouts release them.
- **Cold starts** open a connection on the first request; the pooler keeps that cost low.

## Failure recovery

- If the pooler fails, functions fail fast; alert on connection errors.

## Testing strategy

- Ramp concurrency in a test environment to 3,000; assert server connections stay under the budget.
- Assert requests above the reserved concurrency queue rather than error with a database connection message.

## Interview cross-questions

1. Why is one connection per function a problem? (Answer: the number of functions scales with traffic, while the database connection limit does not.)
2. What does a pooler multiplex? (Answer: many client connections share a smaller set of server connections between transactions.)
3. Why reserve concurrency? (Answer: it caps how many functions can reach the database at once.)
