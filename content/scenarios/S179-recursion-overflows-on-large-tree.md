---
id: S179
title: "An export of a deeply nested category tree crashes with a stack overflow for a few customers"
difficulty: beginner
module: js-ts-internals
scale_assumptions: "Hypothetical: a category tree built by users, normally 5 to 10 levels deep; a few accounts created chains of about 12,000 nested levels through an import bug; the export function is recursive. Numbers are for this exercise."
status: drafted
---

## Problem

Most exports succeed. For a few accounts with very deep trees, the recursive export function exhausts the call stack and crashes the request.

## Constraints

- Every valid tree must export.
- The import bug that produced deep trees must also be fixed.
- Memory and time must stay bounded.

## Naive approach

Increase the stack size.

## Why it fails

Stack size is set by the runtime and cannot be raised per request. A bigger stack only moves the crash to a deeper tree, and the bug that makes deep trees remains.

## Possible solutions

1. **Replace recursion with an explicit stack** in a loop, which uses heap memory and avoids the call stack limit.
2. **Validate depth on import** and reject trees beyond a documented maximum, so the bug cannot create new cases.
3. **Stream the output** so the whole tree is never built in memory at once.

Use options 1 and 2 together. Option 3 is useful for very large exports.

## Recommended architecture

- Iterative traversal with an explicit stack.
- Depth limit enforced at write time with a clear error.
- Tests with trees at the limit and just beyond it.

## Execution flow

1. The export walks the tree with a loop, pushing children onto a stack.
2. Output is written as nodes are visited, with indentation from the stack depth.
3. Trees beyond the limit cannot be created, so the export never sees them.

## Trade-offs

- Iterative code is slightly less readable than recursion for simple trees.
- A depth limit may reject a legitimate deep structure; choose it with the product.

## Edge cases

- **Cycles** in the data cause infinite loops in both recursion and iteration; reject them on import.
- **Very wide trees** need the same care for memory.

## Failure recovery

- Existing deep trees are flagged by a one-time query, and their owners are asked to restructure them.

## Testing strategy

- Export a tree at the depth limit; assert success.
- Attempt to save a tree beyond the limit; assert rejection.

## Interview cross-questions

1. Why does recursion crash here? (Answer: each level adds a frame to the call stack, which has a fixed size.)
2. Why an explicit stack? (Answer: it lives on the heap, which is much larger.)
3. Why fix the import too? (Answer: otherwise deep trees keep being created, and the export keeps needing the workaround.)
