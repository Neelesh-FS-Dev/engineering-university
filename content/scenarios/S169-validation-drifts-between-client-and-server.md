---
id: S169
title: "The form accepts a value on the client that the server rejects, and users lose their input after submitting"
difficulty: intermediate
module: advanced-react
scale_assumptions: "Hypothetical: a registration form validates in the browser with one set of rules; the server validates with a stricter set added later; the form clears on error. Numbers are for this exercise."
status: drafted
---

## Problem

Users fill in the form, pass the browser's checks, submit, and receive an error from the server. The form clears its fields on error, so users retype everything.

## Constraints

- Client and server must agree on what is valid.
- Entered values must survive a server error.
- Validation rules must have one source.

## Naive approach

Add the new server rule to the form's client-side code too.

## Why it fails

Two copies of the rules drift again. The next change will repeat the problem, and the client copy is never authoritative.

## Possible solutions

1. **Share one validation schema** between client and server, so both use the same definition.
2. **Map server errors to fields** and keep the entered values on the form, so a failure never clears input.
3. **Treat the server as the authority**: the client validates for speed, and the server's response wins.

Use all three. The shared schema prevents drift, field mapping keeps input, and the server remains the authority.

## Recommended architecture

- A schema module used by the form and the API handler.
- Form state retained across submission failures.
- Error responses carry field names, following the Problem Details shape ([Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting)).

## Execution flow

1. The user submits; the client checks with the shared schema and passes.
2. The server applies the same schema plus any server-only checks, such as uniqueness, and returns a field error.
3. The form shows the error next to the field and keeps all values.

## Trade-offs

- Shared schemas must run in the browser and the server; keep them to dependency-light code.
- Some checks, such as uniqueness, can only run on the server; show them clearly.

## Edge cases

- **Network failures** must keep input too, not only validation errors.
- **Double submission** while waiting needs the idempotency handling from [Scenario S014](/scenarios/S014).

## Failure recovery

- A rule change shipped without the schema update shows up as a server error; the test below catches it before release.

## Testing strategy

- A contract test that runs the shared schema against a set of valid and invalid samples, and the server's handler against the same samples.
- Assert a server error leaves the entered values in the form.

## Interview cross-questions

1. Why share the schema? (Answer: one definition cannot drift from itself.)
2. What must a failed submission keep? (Answer: the user's input, so they do not retype it.)
3. Which side is authoritative? (Answer: the server, because the client can be bypassed.)
