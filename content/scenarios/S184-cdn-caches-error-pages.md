---
id: S184
title: "A brief outage returned 404 for a product, and the CDN kept serving the 404 for six hours"
difficulty: intermediate
module: networking-browser
scale_assumptions: "Hypothetical: a product page missing from the origin for 10 minutes during a deployment; the CDN caches responses by default for a few hours when no cache header is set on error responses. Numbers are for this exercise."
status: drafted
---

## Problem

During a deployment, one product's page returned 404 for ten minutes. After the origin recovered, the CDN kept serving the 404 for hours, so customers still could not see the product.

## Constraints

- Errors must not be cached for long.
- Successful responses should remain cacheable.
- The fix must not require purging by hand for each incident.

## Naive approach

Purge the product's URL when someone notices.

## Why it fails

Someone must notice, and the purge depends on a person. Other error pages can be cached the same way.

## Possible solutions

1. **Set explicit short cache headers on errors**, such as `no-store` or a very short `max-age` on 404 and 5xx responses, so caches do not hold them.
2. **Configure the CDN's error caching** to its minimum for client errors, checking its default behaviour in its documentation.
3. **Serve a fresh response** when the origin is back, and let the normal cache lifetime apply to successes.

Use options 1 and 2 together. Option 3 is the normal recovery path.

## Recommended architecture

- Origin sends `Cache-Control: no-store` on error responses.
- CDN error caching set to the minimum allowed.
- Monitoring of 404 rates per path, so a surge is noticed.

## Execution flow

1. The origin returns 404 during the deployment; the error response carries `no-store`.
2. The CDN does not keep it; the next request goes to the origin.
3. When the origin recovers, customers see the product at once.

## Trade-offs

- Not caching errors sends more requests to the origin during real errors; protect the origin with rate limits.
- Some 404s are legitimate and frequent; a short cache for them may be wanted.

## Edge cases

- **Soft 404s** that return 200 with a missing-product message are cached as success; the status code must be correct.
- **Redirects** cached for a long time need the same care.

## Failure recovery

- A cached error is cleared with a targeted purge, and the path is added to the monitoring.

## Testing strategy

- Return 404 from the origin and assert the response is not cached by the CDN.
- Assert successful product pages still receive their cache lifetime.

## Interview cross-questions

1. Why are error responses cached at all? (Answer: when no cache header is set, many caches use a default lifetime, sometimes for errors too.)
2. What does `no-store` mean? (Answer: the response must not be stored by caches.)
3. Why not rely on purging? (Answer: it needs a person to notice, and it does not cover the next error.)
