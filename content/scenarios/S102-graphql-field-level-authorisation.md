---
id: S102
title: "A GraphQL API checks login at the top level, so any logged-in user can read other users' salaries through a nested field"
difficulty: advanced
module: auth-security
scale_assumptions: "Hypothetical: an internal GraphQL API with a query for teams, members and a salary field on members; the authentication middleware runs once per request. Numbers are for this exercise."
status: drafted
---

## Problem

Authentication runs for each request, so any logged-in employee passes. Authorisation was assumed for the top-level query only. The nested salary field on a member returns data the user should not see.

## Constraints

- Each sensitive field needs its own check.
- Checks must not depend on the order of fields in the query.
- The fix must cover every resolver, not only the reported one.

## Naive approach

Check the user's role in the top-level resolver and return the whole object.

## Why it fails

GraphQL clients choose the fields. A check at the root does not apply to nested fields, which are resolved separately, and a client can request any field that the schema exposes.

## Possible solutions

1. **Field-level policy.** Each field that is sensitive checks the viewer's permission when it resolves, using a shared policy function.
2. **Schema-level directive** such as `@auth(requires: HR)` on sensitive fields, enforced by one implementation, so the rule sits next to the field.
3. **Separate types for sensitive data** that are only reachable through authorised queries, so the nested path does not exist for others.

Use option 2 for consistency and option 1 for logic that depends on the record, such as "a user can see their own salary." Option 3 suits data that should never be joined.

## Recommended architecture

- A policy module with one function per resource and action.
- Field resolvers for sensitive fields call the policy with the viewer and the record.
- Tests that run each sensitive field as each role.

## Execution flow

1. The client requests `team { members { salary } }`.
2. The `salary` resolver calls the policy with the viewer; the policy denies unless the viewer is HR or the member themselves.
3. The denied field returns null with an authorisation error for that path; other fields return normally.

## Trade-offs

- Per-field checks add cost, which dataloaders and caching per request reduce ([Scenario S056](/scenarios/S056)).
- Forgetting a check on one new field is the main risk; a schema lint can flag unguarded sensitive names.

## Edge cases

- **Aggregates** such as average salary can reveal individual values; apply the same policy to aggregates.
- **Mutations** need the same field-level rules as queries.

## Failure recovery

- A reported exposure is fixed in the policy and reviewed for other fields on the same type.

## Testing strategy

- For every sensitive field, assert the denial for unauthorised roles and the allowance for authorised ones.
- Assert an aggregate over salaries is denied for roles without access.

## Interview cross-questions

1. Why isn't authentication enough? (Answer: it identifies the caller; authorisation decides what they may see, field by field.)
2. Why do nested fields bypass root checks? (Answer: each field is resolved by its own resolver, and the client chooses which to request.)
3. How do aggregates leak? (Answer: an average over one person's record reveals that person's value.)
