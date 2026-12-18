---
id: S065
title: "An internal API reflects any origin in its CORS header, and a malicious site reads user data"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: an API used by the company's dashboard; requests carry session cookies; the server reflects the Origin header and sets credentials to true. Numbers are for this exercise."
status: drafted
---

## Problem

A developer added permissive CORS to fix a local development problem. The server now echoes any requesting origin with credentials allowed. A page on an unrelated site can read the responses for a logged-in employee.

## Constraints

- The dashboard must keep working in every environment it is used in.
- Local development must not need the production configuration.
- Responses containing user data must not be readable by other origins.

## Naive approach

Set `Access-Control-Allow-Origin: *` to remove the errors.

## Why it fails

A wildcard cannot be combined with credentials, so the reflected origin is the real issue; a server that copies the Origin header into the response allows any site. The browser then hands the response to the attacker's page.

## Possible solutions

1. **Allow-list the origins** the dashboard and its staging hosts use, and return only a matching origin.
2. **Do not reflect.** Compare the request origin against the list; if absent, send no CORS headers.
3. **Use `SameSite` cookies** and a CSRF defence so cross-site requests carry no session even when CORS is loose. The [MDN CORS guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) describes the headers and their limits.

Use options 1 and 2 for the header, and option 3 as defence in depth.

## Recommended architecture

- A configuration list of allowed origins per environment, loaded at startup.
- Middleware that returns the matching origin only, with `Vary: Origin`.
- Session cookies with `SameSite=Lax` or `Strict` where the product allows.

## Execution flow

1. The dashboard at its allowed host sends a request with credentials; the server returns that origin.
2. A request from an unknown site receives no CORS header; the browser blocks the page from reading the response.
3. Local development adds its own origin through an environment variable, not code.

## Trade-offs

- Each new host needs a configuration change.
- `SameSite` settings can break legitimate cross-site embeds; check each flow.

## Edge cases

- **Preflight requests** must be answered for allowed origins only.
- **Null origin** from sandboxed frames must not be treated as allowed.

## Failure recovery

- If the allow-list breaks a legitimate host, the fix is a configuration change and a deploy of configuration, not a wildcard.

## Testing strategy

- Send requests with allowed, unknown and missing origins; assert only the allowed one receives the header.
- Assert `Access-Control-Allow-Origin` is never `*` on endpoints that use credentials.

## Interview cross-questions

1. Why is a reflected origin dangerous? (Answer: it lets any site pass the browser's check.)
2. Why can't `*` be used with credentials? (Answer: the browser refuses it, because it would expose credentialed responses to everyone.)
3. Does CORS stop CSRF? (Answer: no; CORS controls reading responses, while CSRF defences control whether the request carries credentials.)
