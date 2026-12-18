---
id: S190
title: "The assistant quotes last year's leave policy after the new version was uploaded, because the old chunks were never removed"
difficulty: intermediate
module: genai-agents
scale_assumptions: "Hypothetical: a document assistant indexes policy documents; uploading a new version adds chunks without removing the old ones; both versions rank highly for queries about leave. Numbers are for this exercise."
status: drafted
---

## Problem

After a policy update, answers cite the old rules. The new document was indexed, but its predecessor's chunks remained, and some ranked higher for common phrasings.

## Constraints

- Answers must come from the current version of each document.
- Old versions must remain available for audit where needed.
- Updates must be reflected quickly.

## Naive approach

Upload the new version and let retrieval rank the best chunks.

## Why it fails

Ranking is by similarity, and the old text may be more similar to the query. Nothing tells the system which version is current.

## Possible solutions

1. **Version every document** with an identifier and an effective date, and mark exactly one version as current.
2. **Retrieve only current versions** by filtering on the current flag before ranking ([Lesson L023](/learn/genai-agents/rag-retrieval-augmented-generation) covers filtering before retrieval).
3. **Replace chunks on update** by deleting the old version's chunks from the active index, while keeping the version record.
4. **Cite version and date** in every answer, so the reader sees which rules were used.

Use all four. Versioning and the current filter decide what is searchable; replacement keeps the index clean; citations let readers check.

## Recommended architecture

- Document record with version, effective date and current flag.
- Index entries carry the document ID and version; the query filters current versions.
- Answers show the document title, version and effective date.

## Execution flow

1. The new version is uploaded; its chunks are indexed and the old version is marked superseded.
2. The old version's chunks are removed from the active index and kept in archive storage.
3. A leave question retrieves only the current version and cites its effective date.

## Trade-offs

- Archive storage holds old versions for audit; set a retention rule.
- Filtering by current version adds a condition to every query.

## Edge cases

- **Mid-year changes** with different effective dates for different groups need the filter to consider the date and the group.
- **Documents removed** entirely must also leave the index.

## Failure recovery

- A wrong answer traced to an old version is fixed by correcting the current flag, which is immediate.

## Testing strategy

- Upload a new version; assert the answer cites the new version and no chunk from the old one is returned.
- Assert superseded versions never appear in the active index.

## Interview cross-questions

1. Why isn't similarity enough to pick the current policy? (Answer: similarity measures text match, not which text is in force.)
2. Why keep old versions? (Answer: audits and disputes may need to see what applied at a past date.)
3. What should an answer show? (Answer: the source document, its version and its effective date.)
