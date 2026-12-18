---
id: S085
title: "A device telemetry pipeline drops data during a regional outage and then floods the system when it recovers"
difficulty: advanced
module: system-design
scale_assumptions: "Hypothetical: 500,000 devices send a reading every 10 seconds (about 50,000 writes per second); a regional outage lasts 20 minutes; devices buffer locally for at most 15 minutes. Numbers are for this exercise."
status: drafted
---

## Problem

During an outage, devices buffer readings. When the region returns, all buffers drain at once, sending a spike far above normal load. The ingest service falls over, and more data is dropped.

## Constraints

- Readings must not be lost within the buffer window.
- Recovery must not overwhelm ingestion.
- Older readings must still be stored in order where it matters.

## Naive approach

Devices retry sending immediately when they reconnect.

## Why it fails

Every device sends at the same moment. Ingestion sees a burst many times its normal rate, and retries from failures add more.

## Possible solutions

1. **Jittered drain on the device.** Each device waits a random delay within a window before sending its backlog, spreading the load over minutes.
2. **Server-side admission control.** Ingestion accepts at a fixed rate and returns 429 or 503 with `Retry-After` beyond it; devices honour the header.
3. **A durable queue** between the ingest API and storage, so acceptance is fast and processing is paced.
4. **Priority for recent data**, so current readings are stored before the backlog.

Use all four. Jitter spreads the load at the source, admission control protects the service, the queue absorbs the rest, and priority keeps current data fresh.

## Recommended architecture

- Devices buffer with timestamps and sequence numbers; the server dedupes by device and sequence.
- Ingest API validates and enqueues; workers write in batches.
- Dashboards show backlog age per region.

## Execution flow

1. The region returns; each device waits a random 0 to 5 minutes before draining.
2. Ingestion accepts batches at the configured rate and returns `Retry-After` when full.
3. Workers write the backlog in time order behind live data.

## Trade-offs

- Jitter means the backlog takes minutes to clear; dashboards must show that it is arriving, not missing.
- A durable queue adds latency for readings that need to be fresh.

## Edge cases

- **Devices with clocks wrong** during the outage; sequence numbers, not timestamps alone, order them.
- **Readings older than the buffer window** are lost by design; the device reports the gap.

## Failure recovery

- If the queue fills, ingestion refuses new data with 503 rather than accepting and losing it.

## Testing strategy

- Simulate a 20-minute outage with 500,000 devices; assert ingestion never exceeds its rate and no accepted reading is lost.
- Assert duplicate batches are discarded by sequence.

## Interview cross-questions

1. Why does synchronised retry cause harm? (Answer: it creates a burst that the system cannot absorb.)
2. What does admission control protect? (Answer: the service's ability to keep working under load, at the cost of rejecting some work early.)
3. Why dedupe by sequence? (Answer: a retried batch must not create duplicate readings.)
