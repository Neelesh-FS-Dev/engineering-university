---
id: S197
title: "Answers became twice as slow after adding a re-ranking step, and the extra model calls doubled the monthly bill"
difficulty: intermediate
module: genai-agents
scale_assumptions: "Hypothetical: a retrieval assistant retrieves 50 chunks and sends each candidate to a re-ranking model; the re-ranker adds 1.2 seconds and roughly doubles per-query cost; answer quality improved by a few points on the evaluation set. Numbers are for this exercise."
status: drafted
---

## Problem

A re-ranking step improved answer quality slightly, but it doubled latency and cost. The team is not sure the gain justifies the change, and nobody measured the trade-off.

## Constraints

- Quality and cost must be compared on the same evaluation.
- Latency must stay within the product's target.
- Cost per answer must be known.

## Naive approach

Keep the re-ranker because quality went up.

## Why it fails

Quality is one dimension. Without cost and latency targets, the decision is not made on the trade-off the product needs.

## Possible solutions

1. **Re-rank fewer candidates**, such as the top 10 instead of 50, which cuts most of the cost for much of the gain.
2. **Use a smaller or cheaper re-ranker**, tested against the same evaluation.
3. **Re-rank conditionally**, only when the first retrieval's scores are close, which skips the step for easy questions.
4. **Cache re-ranking results** for repeated questions with identical candidates.

Use option 1 and measure, then option 3 for the rest. Option 2 depends on what the cheaper model can do.

## Recommended architecture

- Evaluation report with quality, p95 latency and cost per answer for each variant.
- Re-ranking configured by candidate count and a score-gap rule.
- A budget per query checked in the pipeline ([Scenario S160](/scenarios/S160)).

## Execution flow

1. The retrieval returns 50 candidates; the first scores are clearly separated, so re-ranking is skipped.
2. For close scores, the top 10 are re-ranked, adding a fraction of the earlier latency.
3. The answer and its cost are logged for the evaluation.

## Trade-offs

- Conditional re-ranking adds a rule to maintain.
- A smaller re-ranker can lose the quality gain on hard questions.

## Edge cases

- **Re-ranking changes citations** and the order the model sees; the citation check must still pass ([Scenario S045](/scenarios/S045)).
- **Provider outages** for the re-ranker need a fallback to the first-stage order.

## Failure recovery

- If the re-ranker is unavailable, answers use retrieval order and the response notes the reduced mode, rather than failing.

## Testing strategy

- Run the evaluation for each variant; assert the chosen one meets the latency and cost targets with acceptable quality.
- Assert the fallback path returns answers when the re-ranker fails.

## Interview cross-questions

1. What does a re-ranker do? (Answer: it scores retrieved candidates more precisely for the query, usually at higher cost per candidate.)
2. Why measure cost per answer? (Answer: a quality gain has to be weighed against what each answer costs.)
3. When is conditional re-ranking sensible? (Answer: when first-stage scores already separate the answer clearly, so the extra step adds little.)
