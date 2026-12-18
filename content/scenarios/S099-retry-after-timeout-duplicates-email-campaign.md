---
id: S099
title: "A bulk send API times out and the client retries, so 80,000 subscribers get the campaign twice"
difficulty: intermediate
module: api-backend-architecture
scale_assumptions: "Hypothetical: a campaign API accepts a list of recipients and a template; the request takes 45 seconds to accept the list; the client timeout is 30 seconds; the retry sends the full list again. Numbers are for this exercise."
status: drafted
---

## Problem

The client sends a campaign to 80,000 subscribers. The server accepts the list but takes longer than the client's timeout to respond. The client retries, and the server queues a second full send.

## Constraints

- A campaign must be sent once per recipient.
- Clients with slow networks must still be able to submit large requests.
- Long-running work must not depend on one open request.

## Naive approach

Increase the client timeout to 120 seconds.

## Why it fails

A longer timeout fixes this request only. Any slow response will still trigger a retry, and the server still has no record that the campaign was already accepted.

## Possible solutions

1. **Idempotency key per campaign**, supplied by the client and stored with the campaign. A retry with the same key returns the original campaign.
2. **Asynchronous acceptance.** The server stores the list and returns 202 with a campaign ID at once; sending happens in a job that reads the stored list.
3. **Upload the recipient list first** as a file or batch, then create the campaign from its ID, so a retry of the create call is cheap and safe.

Use options 1 and 2 together. Option 3 suits very large lists.

## Recommended architecture

- Campaign creation requires an idempotency key.
- The recipient list is stored in batches under the campaign.
- The send job processes batches with its own idempotency per recipient and campaign.

## Execution flow

1. The client creates the campaign with key K and uploads the list in batches.
2. The server returns 202 with the campaign ID; the send job begins.
3. A retry of the create call with key K returns the same campaign ID and does not queue a new send.

## Trade-offs

- Asynchronous acceptance means the client polls for status.
- Storing lists adds storage and needs deletion rules.

## Edge cases

- **Retry with a different list under the same key** must be rejected, not merged.
- **Partial batch failure** must not resend batches that completed.

## Failure recovery

- A duplicate campaign that did send is cancelled for remaining recipients where the provider allows, and the affected subscribers are reported.

## Testing strategy

- Send the create request twice with the same key; assert one campaign and one send job.
- Kill the send job midway and restart it; assert each recipient receives the email once.

## Interview cross-questions

1. Why is a longer timeout not a fix? (Answer: any slow response still causes a retry; the retry needs a safe response.)
2. What does the idempotency key protect? (Answer: the create action from being applied twice when the client repeats it.)
3. Why separate acceptance from sending? (Answer: acceptance is quick and safe to retry; sending is long and must be resumable.)
