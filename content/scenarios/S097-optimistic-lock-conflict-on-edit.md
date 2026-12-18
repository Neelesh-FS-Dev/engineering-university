---
id: S097
title: "Two editors save the same document and the second save silently overwrites the first"
difficulty: intermediate
module: transactions-locking
scale_assumptions: "Hypothetical: a collaborative document editor without real-time merge; about 500 documents are edited by two or more people at once each day; saves are full-document writes. Numbers are for this exercise."
status: drafted
---

## Problem

Two people open the same document, both edit different paragraphs, and save. The second save replaces the whole document with its own copy, so the first person's paragraph is gone.

## Constraints

- A save must not silently discard another person's changes.
- Editors should see a conflict they can resolve.
- Single-editor saves must stay fast.

## Naive approach

Last save wins.

## Why it fails

A full-document write has no notion of the version it was based on. The database accepts it, and the earlier change is lost with no record.

## Possible solutions

1. **Version check on save (optimistic locking).** The client sends the version it loaded. The update succeeds only if the stored version still matches, which is a conditional update: `UPDATE documents SET body=$1, version=version+1 WHERE id=$2 AND version=$3`. Zero rows updated means a conflict.
2. **Conflict view** that shows both versions and lets the editor merge or choose.
3. **Operational transforms or CRDTs** for real-time co-editing. These are a larger design, appropriate when simultaneous editing is the product.

Use option 1 with option 2 for most products. Option 3 is only right when the product is real-time co-editing.

## Recommended architecture

- Version column on documents, incremented on each successful save.
- Save API returns 409 with the current version when the check fails, following the Problem Details shape in [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting).
- Client keeps the local draft on conflict and shows a comparison.

## Execution flow

1. Editor A and B both load version 7.
2. A saves; the conditional update matches; the version becomes 8.
3. B saves with version 7; zero rows match; B receives 409 and sees the difference before deciding.

## Trade-offs

- Conflicts add an interruption; good merge views keep it small.
- Versions add a column and a check on every save.

## Edge cases

- **Autosave** triggers many saves; batch them and handle conflicts without losing the draft.
- **Deleted documents** return not found, not a conflict.

## Failure recovery

- Conflicting drafts are kept on the client until the editor resolves them, so no work is lost on a page reload.

## Testing strategy

- Two concurrent saves from version 7; assert one succeeds and one returns 409.
- Assert the version increments exactly once per successful save.

## Interview cross-questions

1. What is optimistic locking? (Answer: each write checks the version it was based on, and conflicts are detected rather than prevented by locks.)
2. Why not lock the document while editing? (Answer: a pessimistic lock blocks others for as long as the editor is idle.)
3. What does a 409 response give the client? (Answer: the reason for the refusal and the current state needed to resolve it.)
