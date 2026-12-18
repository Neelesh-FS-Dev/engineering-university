---
id: S081
title: "A reporting query shows one customer the figures of another because the tenant filter was missing from one join"
difficulty: advanced
module: databases
scale_assumptions: "Hypothetical: a multi-tenant SaaS database with a shared schema and a tenant_id column on every table; a report joins three tables and filters tenant_id on only one of them. Numbers are for this exercise."
status: drafted
---

## Problem

A customer's monthly report includes invoice totals from other tenants. The join pulls rows from the invoices table without the tenant filter, and the filter was applied only to the first table.

## Constraints

- No query may return another tenant's rows, whatever the join shape.
- The fix must cover every query, not only this report.
- Performance must not regress.

## Naive approach

Add the tenant filter to this one report.

## Why it fails

The same mistake is likely in other queries. A fix to one report leaves the pattern in place.

## Possible solutions

1. **Row-level security** in PostgreSQL, with a policy on each table that compares `tenant_id` to a session setting. The policy applies to every query, including joins, without per-query filters. The [PostgreSQL row security documentation](https://www.postgresql.org/docs/16/ddl-rowsecurity.html) explains the feature.
2. **Tenant-scoped repository layer** that adds the filter to every query it builds, and a lint or test that rejects raw queries without it.
3. **Separate schemas or databases** per tenant for the most sensitive data.

Use option 1 as the enforced control and option 2 as the way code is written. Option 3 is costly and suits very high sensitivity.

## Recommended architecture

- Each request sets the tenant in the database session from the authenticated identity, never from a request parameter.
- RLS enabled and forced on every tenant table, with tests that run as the application role.
- A test suite that creates two tenants with overlapping data and asserts no cross-tenant rows for each query.

## Execution flow

1. The request authenticates and sets the session tenant.
2. The report query joins three tables; RLS filters each table to the session tenant.
3. The result contains only the customer's rows, regardless of the join.

## Trade-offs

- RLS adds planning cost and can complicate some query plans; measure it on the slowest reports.
- Owners of tables bypass RLS unless it is forced; the application role must not be the owner.

## Edge cases

- **Background jobs** that run across all tenants need an explicit, audited role.
- **Admin tools** need a separate path; do not reuse the application role.

## Failure recovery

- If a leak is found, identify affected tenants from access logs and follow the incident and notification process.

## Testing strategy

- Run every report query as tenant A with data from tenant B present; assert zero B rows.
- Assert RLS is enabled and forced on every table with a tenant column, checked by a migration test.

## Interview cross-questions

1. Why is an application-level filter fragile? (Answer: each new query must remember it; one missed join leaks data.)
2. What does FORCE ROW LEVEL SECURITY do? (Answer: it applies the policies to the table owner too.)
3. Why take the tenant from the session, not the request? (Answer: a request parameter is attacker-controlled.)
