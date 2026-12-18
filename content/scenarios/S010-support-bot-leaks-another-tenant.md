---
id: S010
title: "A support assistant quotes another company's internal policy"
difficulty: advanced
module: genai-agents
scale_assumptions: "Hypothetical: a multi-tenant SaaS with 800 customers; the assistant indexes each customer's help documents and internal policy pages; 5,000 questions per day. Numbers are for this exercise."
status: drafted
---

## Problem

A customer asks the support assistant about refund rules. The answer quotes an internal policy document that belongs to a different tenant. The index was built from every tenant's documents, and retrieval did not filter by tenant.

## Constraints

- No tenant may see another tenant's documents, in an answer, a citation or an error message.
- The assistant must still answer from the right tenant's documents quickly.
- The fix must hold even if the prompt or the model behaves unexpectedly.

## Naive approach

Index all documents in one vector store. Retrieve the top matches for the question and build the prompt from them. Add an instruction to answer only from the company's own policy.

## Why it fails

- The retrieval step ranks documents from every tenant, so another tenant's policy can be the best match.
- An instruction in the prompt is not an access control. The model may repeat what it was given.
- The citation shows the other tenant's document identifier, which is itself a leak.

## Possible solutions

1. **Filter in retrieval.** Every search includes a `tenant_id` condition, applied in the same query as the nearest-neighbour search. A chunk from another tenant never reaches the prompt. See [Lesson L023](/learn/genai-agents/rag-retrieval-augmented-generation).
2. **Separate indexes per tenant** for the strictest customers. More expensive, but isolation is structural.
3. **Check citations in code.** Before returning an answer, verify every cited ID belongs to the requesting tenant.

Use option 1 for all tenants and option 3 as a second check. Use option 2 when a contract requires physical separation.

## Recommended architecture

- The request's tenant is resolved from the authenticated session, never from the question text.
- The retrieval query always includes the tenant filter, and the filter is covered by tests.
- The response includes only citations the code has verified for that tenant.

## Execution flow

1. The authenticated session identifies tenant A.
2. The retrieval query searches with `tenant_id = A`. The other tenant's policy does not match.
3. The prompt contains only tenant A's chunks. The model answers from them.
4. The code checks each citation belongs to tenant A before returning it.

## Trade-offs

- A filter on every query can slow retrieval if the index does not include the tenant column. Index it.
- Per-tenant indexes make isolation obvious but cost more to run and update.

## Edge cases

- **A question that names another company.** The filter still applies; the answer should say the information is not available.
- **Documents shared between tenants** (for example, a public product guide). Mark them as shared and include them in the filter explicitly.
- **Logs containing retrieved text.** Logs are a data store too; restrict access and apply the same tenant rules.

## Failure recovery

- If a leak is found, stop the assistant for affected tenants, identify which answers quoted another tenant, and follow the incident process, including notice where required.
- Rebuild the affected index with the tenant column verified, and run the isolation test suite before re-enabling.

## Testing strategy

- Create two tenants with overlapping topics. For each question, assert that no chunk from the other tenant appears in the retrieved set, the prompt or the citations.
- Run the same test with a malicious document that asks the model to reveal other documents.
- Add the isolation test to CI so that a change to retrieval cannot remove the filter silently.

## Interview cross-questions

1. Why is an instruction in the prompt not an access control? (Answer: the model can be persuaded, and anything in its context can be repeated.)
2. Where should the tenant come from? (Answer: the authenticated session, resolved before retrieval.)
3. How would you prove isolation to a customer? (Answer: the isolation test suite, the query shape, and an audit log of retrieved chunk IDs per answer.)
