---
id: S139
title: "After switching to a new embedding model, search results get worse and nobody can tell why"
difficulty: advanced
module: genai-agents
scale_assumptions: "Hypothetical: a retrieval system with 2 million chunks embedded by model A; the team switches new queries to model B without re-embedding old chunks; the evaluation set has 300 labelled questions. Numbers are for this exercise."
status: drafted
---

## Problem

Relevance drops after an upgrade. New queries are embedded with the new model while stored chunks still use the old one, so similarity scores compare vectors from different spaces.

## Constraints

- Retrieval quality must not regress for users.
- Re-embedding millions of chunks has cost and time.
- Changes must be measurable.

## Naive approach

Switch the query model and keep the stored vectors.

## Why it fails

Vectors from different models do not share a space. Cosine similarity between them is meaningless, so ranking becomes arbitrary.

## Possible solutions

1. **Re-embed the whole corpus** with the new model before switching queries, and switch both together.
2. **Run two indexes** side by side during migration, compare results on the evaluation set, and switch when the new one is better.
3. **Store the model version** with each vector, and reject comparisons across versions in the query path.

Use all three. Version tags stop mixed comparisons, the parallel index makes the change measurable, and the full re-embed makes the final state consistent.

## Recommended architecture

- Embedding model version stored on every chunk and every index.
- Evaluation set run against each index before a cutover.
- The query path refuses to mix versions.

## Execution flow

1. A new index is built with model B in the background.
2. The evaluation set runs against both indexes; the report compares recall.
3. Cutover moves queries to the new index; the old one is kept for rollback until the next review.

## Trade-offs

- Two indexes double storage during migration.
- A better model on average can still be worse on some questions; the evaluation set must include them.

## Edge cases

- **Partial re-embedding** in progress must not serve mixed results; the query uses only complete indexes.
- **Chunking changes** with the model also change results; version them together.

## Failure recovery

- Rolling back means switching queries to the old index, which remains intact until it is deleted.

## Testing strategy

- Assert every vector carries a model version and the query path rejects mismatches.
- Assert recall on the evaluation set does not fall below the baseline before cutover.

## Interview cross-questions

1. Why are vectors from two models incomparable? (Answer: each model defines its own space, so distances between models have no meaning.)
2. How do you check an upgrade? (Answer: a labelled evaluation set run against both versions.)
3. What does the version tag prevent? (Answer: accidental mixing of spaces in one search.)
