---
id: S082
title: "A sort parameter from the URL is pasted into a query and allows reading other tables"
difficulty: intermediate
module: auth-security
scale_assumptions: "Hypothetical: a list endpoint accepts sort=<column> and builds ORDER BY from it; the database user can read the users table. Numbers are for this exercise. Describes a defensive review; no live system is involved."
status: drafted
---

## Problem

A review finds that `sort` is concatenated into the query text. Parameters are safe for values, but identifiers such as column names cannot be bound as parameters, so the string goes straight into the SQL.

## Constraints

- Sorting by the documented columns must keep working.
- The fix must not rely on escaping strings by hand.
- The database role must have the least privilege needed.

## Naive approach

Strip quotes and semicolons from the parameter.

## Why it fails

Blocklists miss cases: subqueries, comments and encodings can get past them. The query still treats user text as SQL.

## Possible solutions

1. **Allow-list the column names** in code, and map the request value to a fixed identifier. Anything not in the map is a 400 error.
2. **Use a query builder** that quotes identifiers, combined with the allow-list.
3. **Least-privilege database role** for the endpoint, with no access to sensitive tables.

Use option 1 always. Option 3 limits damage if a future bug slips through.

## Recommended architecture

```ts
const SORTABLE = { created: 'created_at', name: 'name' } as const;
type SortKey = keyof typeof SORTABLE;
const column = SORTABLE[sort as SortKey];
if (!column) throw new ApiProblem(400, 'Unknown sort field');
```

The identifier comes from the fixed map, and the value is never part of the text.

## Execution flow

1. The request sends `sort=name`; the map returns `name`.
2. The query is built with that identifier; the user's text never enters the SQL.
3. An unknown value returns 400 before any database call.

## Trade-offs

- Adding a sortable column needs a code change; that is the intended control.
- The direction parameter needs the same treatment: allow `asc` and `desc` only.

## Edge cases

- **Case differences** in the parameter: normalise before lookup, or reject.
- **Default sort** when the parameter is missing must come from the map too.

## Failure recovery

- If an injection is found in production, patch the endpoint first and then review other endpoints that build identifiers the same way.

## Testing strategy

- Send payloads with quotes, comments and subqueries; assert 400 and no database error.
- Assert every sortable column in the map returns rows in order.

## Interview cross-questions

1. Why can't identifiers be parameters? (Answer: placeholders stand for values; the database does not accept them as column names.)
2. Why is a blocklist weak? (Answer: there are many ways to write the same dangerous text, and the list cannot cover them.)
3. What does the least-privilege role add? (Answer: it limits what an injected query could read even if the control fails.)
