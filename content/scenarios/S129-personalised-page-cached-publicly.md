---
id: S129
title: "A personalised home page is cached by a shared CDN, and users see each other's names"
difficulty: advanced
module: networking-browser
scale_assumptions: "Hypothetical: a server-rendered home page that shows the logged-in user's name; the response is cached at the CDN with a 60-second TTL because it lacked a private directive; about 3 percent of requests hit the cache. Numbers are for this exercise."
status: drafted
---

## Problem

A user sees another user's name on the home page for a minute at a time. The page is cached by a shared CDN because its response did not say that it was personal.

## Constraints

- Personal pages must never be cached by shared caches.
- Public pages should still be cached to protect the origin.
- The fix must work for every CDN in front of the app.

## Naive approach

Add a short cache time, so the leak lasts less long.

## Why it fails

A cache of any length can leak another user's data. The duration reduces the window but not the risk.

## Possible solutions

1. **`Cache-Control: private` or `no-store`** on personalised responses, so shared caches do not store them. The [MDN Cache-Control reference](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control) defines the directives.
2. **Vary on the session cookie** only if the CDN can key on it safely; a cookie-keyed cache is a different risk and must be designed explicitly.
3. **Separate personal and public content**: the public shell is cached, and personal data is fetched by a private API call.

Use option 3 as the design and option 1 as the header on personal responses.

## Recommended architecture

- Public page shell cached at the edge.
- Personal data loaded by an authenticated API call from the browser.
- Responses containing personal data carry `private, no-store`.

## Execution flow

1. The edge serves the public shell from cache.
2. The browser calls the personal endpoint with its cookie; the response is `no-store`.
3. Each user sees only their own name.

## Trade-offs

- A client-side personal fetch adds a request and a brief loading state.
- Server rendering of personal content loses the edge cache benefit for those pages.

## Edge cases

- **CDN configured to ignore Cache-Control** overrides; check the CDN's settings, not just the headers.
- **Errors** that include personal data must not be cached either.

## Failure recovery

- If a leak is found, purge the cached responses and review every cache rule for personal routes.

## Testing strategy

- Request the personal page through the CDN with two users; assert no response is shared.
- Assert personal responses carry `private` or `no-store`.

## Interview cross-questions

1. Why is `private` different from `public`? (Answer: `private` allows only the browser to store the response, not shared caches.)
2. Why not rely on a short TTL? (Answer: any shared storage of personal data is a leak, however brief.)
3. What is the safe split? (Answer: public content cached, personal content fetched privately.)
