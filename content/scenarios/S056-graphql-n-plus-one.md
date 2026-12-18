---
id: S056
title: "A GraphQL query for 100 orders with their customers runs 101 database queries"
difficulty: intermediate
module: api-backend-architecture
scale_assumptions: "Hypothetical: an orders query returns 100 orders, each with a customer field; each customer lookup is a separate query; database round trip is 2 ms. Numbers are for this exercise."
status: drafted
---

## Problem

A list query that should take one database round trip runs one query for the orders and one per order for the customer. The endpoint takes 250 ms and the database sees a spike of small queries.

## Constraints

- The API shape must not change for clients.
- Batching must not leak one customer's data into another's response.
- The fix must apply to every resolver of this kind, not just one.

## Naive approach

Load each order's customer inside the field resolver.

## Why it fails

The resolver for `customer` runs once per order. Each call issues its own query, so the total grows with the list length. This is the N+1 problem.

## Possible solutions

1. **DataLoader batching.** Collect all customer IDs requested in one tick and load them in a single query, then return each order's customer from the batch. The [DataLoader project README](https://github.com/graphql/dataloader) describes the pattern.
2. **Join in the parent query** when the parent resolver already fetches the data, so the field reads it without a new query.
3. **Limit depth and list size** with query cost analysis, so a client cannot ask for more nested work than the server can serve.

Use option 1 for general fields, option 2 when the join is cheap, and option 3 always.

## Recommended architecture

- A request-scoped loader created per request, so batches never mix requests.
- Cost limit on the query, rejecting requests above a threshold with a clear error.
- Query logs with the number of database calls per request.

## Execution flow

1. The orders resolver returns 100 orders.
2. The `customer` field registers each customer ID with the loader; the loader runs one query for the batch.
3. Each order receives its customer from the batch result.

## Trade-offs

- A per-request loader holds results only for the request; it does not cache across requests.
- Cost analysis needs tuning, or it rejects valid queries.

## Edge cases

- **Missing customers** must return null for that order, not fail the whole batch.
- **Authorisation** per customer must still run; batching does not remove the check.

## Failure recovery

- A slow batch query affects every order in the list; use the query timeout from the database layer.

## Testing strategy

- Count database queries for a list of 100 orders; assert two, not 101.
- Assert a customer the user may not read returns an authorisation error for that field only.

## Interview cross-questions

1. What causes N+1? (Answer: a per-item field resolver that issues its own query.)
2. Why is the loader created per request? (Answer: so a batch and its cache never leak data between users.)
3. Why limit query cost? (Answer: nested queries can ask for unbounded work from a small request.)
