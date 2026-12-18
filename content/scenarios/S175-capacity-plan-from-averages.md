---
id: S175
title: "The service fails during every promotion because capacity was planned on average traffic, not on peak"
difficulty: intermediate
module: system-design
scale_assumptions: "Hypothetical: average traffic is 800 requests per second; promotions produce a peak of 9,000 requests per second for about 20 minutes; the plan used the average with a 30 percent margin. Numbers are for this exercise."
status: drafted
---

## Problem

The fleet is sized for a daily average with a margin. Promotions multiply traffic by more than ten, and the service degrades for the duration of each one.

## Constraints

- Capacity must match the peaks the business actually produces.
- Cost must be justified by the risk it removes.
- The plan must be reviewed as traffic grows.

## Naive approach

Add a larger margin to the average.

## Why it fails

A margin of 30 percent does not cover a peak ten times the average. Any fixed margin has the same problem, and the cost to cover the peak with a margin is high.

## Possible solutions

1. **Plan on the observed peak** and the expected peaks of known events, from traffic history and the marketing calendar.
2. **Autoscaling with headroom**, which handles growth within a time window, plus a pre-scaling step before scheduled events ([Scenario S144](/scenarios/S144)).
3. **Shed load gracefully** during peaks, serving cached or simplified responses for non-essential features.
4. **Test at peak** with load tests that reproduce the promotion's shape, not only its average.

Use all four. The plan uses real peaks, scaling covers the ramp, load shedding protects the core, and tests check the result.

## Recommended architecture

- Capacity model built from peak percentiles and event calendars.
- Scheduled scale-out before known events.
- Degradation modes defined for each non-essential feature.

## Execution flow

1. A promotion is scheduled; the capacity step scales out an hour before it.
2. Traffic climbs; non-essential features switch to cached responses at a set threshold.
3. The core checkout stays within its latency target throughout.

## Trade-offs

- Pre-scaling costs money for events that may fall short.
- Degradation modes need product agreement and testing.

## Edge cases

- **Peaks that are larger than any past peak** need a documented plan, not a guess.
- **Dependencies** have their own limits; the plan must include them ([Scenario S038](/scenarios/S038)).

## Failure recovery

- A failed promotion is reviewed with the traffic data; the capacity model is updated with the real peak.

## Testing strategy

- Replay a recorded promotion's traffic shape against staging; assert the core stays within its latency target.
- Assert degradation switches on at the threshold and off when traffic falls.

## Interview cross-questions

1. Why is an average the wrong basis? (Answer: systems fail at peaks, not at averages.)
2. What is load shedding? (Answer: deliberately serving less to protect the most important work.)
3. What should pre-scaling be based on? (Answer: the calendar of known events and their past peaks.)
