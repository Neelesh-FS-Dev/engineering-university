---
id: S130
title: "The monthly image bill triples because every requested size is generated and stored as a new file"
difficulty: intermediate
module: aws-cloud
scale_assumptions: "Hypothetical: a marketplace serves product images with on-demand resizing; clients request arbitrary widths from 50 to 2,000 pixels; each unique size is stored; about 40 million image requests a day. Numbers are for this exercise. Not run against a provider; cost behaviour is described in general terms."
status: drafted
---

## Problem

Clients request images at any width, and each new width creates a stored variant. Storage, transform compute and cache misses grow with every new size, and the bill rises faster than traffic.

## Constraints

- Images must look right on all supported devices.
- Costs must be predictable.
- Existing URLs must keep working.

## Naive approach

Generate any requested width on first access and keep it.

## Why it fails

The number of possible widths is large. Each one is a separate object, cache entry and transform, and clients can request many of them, including by accident or abuse.

## Possible solutions

1. **Allow-list the sizes** the product uses, such as five breakpoints. Other requests are rounded to the nearest allowed size or refused.
2. **Derive sizes from a single original** and cache the derivatives at the edge with long lifetimes, so each size is generated once.
3. **Use content-hashed URLs** so changing an image does not require purging, and cache forever.

Use options 1 and 3 together. Option 2 is the mechanism; option 1 limits the number.

## Recommended architecture

- A fixed set of widths in the image URL schema.
- Originals in storage; derivatives generated on first request and cached at the CDN.
- Rate limits on the transform endpoint for unknown clients.

## Execution flow

1. A client requests width 640; it is in the allow-list and maps to the 640 derivative.
2. A request for width 637 rounds to 640 or is refused.
3. The derivative is cached; later requests are served from the edge.

## Trade-offs

- Rounding sizes means some devices get a slightly larger or smaller image than the exact width.
- Refusing unknown widths can break third-party integrations; document the sizes.

## Edge cases

- **Format negotiation** (such as a modern image format for supporting browsers) multiplies variants; limit the formats too.
- **Abuse** through many unique parameters is blocked by the allow-list.

## Failure recovery

- A cost alert on transform counts catches a new client that requests unusual sizes.

## Testing strategy

- Request 200 random widths; assert the number of stored derivatives is bounded by the allow-list.
- Assert a changed original gets a new URL and the old one can be cached indefinitely.

## Interview cross-questions

1. Why is an open-ended size parameter risky? (Answer: each value is a new object to create, store and cache.)
2. Why content-hashed URLs? (Answer: a changed image gets a new URL, so caches never serve stale content.)
3. What does an allow-list trade away? (Answer: exact sizes for some clients, in exchange for predictable cost.)
