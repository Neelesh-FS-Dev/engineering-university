---
id: S200
title: "Uploads of 60 MB fail with a generic error because the CDN accepts them and the origin rejects them with a different limit"
difficulty: intermediate
module: networking-browser
scale_assumptions: "Hypothetical: a CDN with a request body limit of 100 MB; the origin's proxy limit is 25 MB; the application allows 50 MB; users see a generic failure after the upload completes. Numbers are for this exercise."
status: drafted
---

## Problem

Users upload 60 MB files. The upload runs for most of its time, then fails with a generic error. The origin rejects the body with 413, but the page does not explain why, and the CDN's own limit is higher than the origin's.

## Constraints

- The limit the user sees must match the limit enforced.
- Failures must explain themselves.
- Limits across the chain must be consistent or documented.

## Naive approach

Raise the origin's limit to 100 MB.

## Why it fails

It fixes this symptom but leaves three limits in three places, and they will drift again. It also accepts bodies larger than the application wants to store.

## Possible solutions

1. **Set one limit** in configuration, derived for each layer, and check that each layer's limit is at least as high as the one above it in the path.
2. **Check size in the browser** before the upload begins, using the same limit the server enforces.
3. **Return a specific error** for 413 responses, so the page can say the file is too large and show the maximum.
4. **Use direct uploads** to storage with a presigned policy, which avoids the proxy body limits entirely ([Scenario S028](/scenarios/S028)).

Use options 1, 2 and 3 together. Option 4 is the design for large files.

## Recommended architecture

- Limit defined once and written into each layer's configuration by the pipeline.
- Client-side check with the same value.
- 413 handled with a message that includes the maximum size.

## Execution flow

1. The user picks a 60 MB file; the page refuses it at once and shows the maximum of 50 MB.
2. A file within the limit uploads; each layer's limit is above the application's.
3. Any 413 from a layer shows the specific message.

## Trade-offs

- Client-side checks are a convenience, not enforcement; the server still checks.
- Direct uploads change how the server validates files ([Project P06](/projects/P06)).

## Edge cases

- **Multipart requests** add overhead to the body size; the limit must account for it or state that the file limit excludes it.
- **Retries** after a 413 should not start.

## Failure recovery

- A changed limit is applied to every layer in one pipeline change, with a test that the chain is consistent.

## Testing strategy

- Upload a file one byte over each layer's limit; assert the specific error appears and names the maximum.
- Assert every layer's configured limit is at least the application limit, in a configuration test.

## Interview cross-questions

1. Why do limits drift between layers? (Answer: each layer is configured separately, often by different teams, with different defaults.)
2. Why check in the browser first? (Answer: it stops a doomed upload before the user waits for it to finish.)
3. What should a 413 tell the user? (Answer: that the file is too large and what the maximum is.)
