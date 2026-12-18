---
id: S198
title: "A database password defined in Terraform is readable by everyone who can read the state file"
difficulty: intermediate
module: aws-cloud
scale_assumptions: "Hypothetical: infrastructure state stored in a bucket readable by 60 engineers and several CI jobs; a database resource was created with a password set in configuration; the state contains the value in plain text. Numbers are for this exercise. Not run against AWS; state contents are described from Terraform's documentation."
status: drafted
---

## Problem

The database password was set directly in the configuration. Terraform stores resource attributes in its state, so the password is in the state file, which many people and jobs can read.

## Constraints

- Secrets must not be in state files or version control.
- Infrastructure must still be created reproducibly.
- Access to state must be limited to what each person needs.

## Naive approach

Mark the variable as sensitive.

## Why it fails

Sensitive marking hides values in plan output, but it does not remove them from the state. The state still holds the value in plain text.

## Possible solutions

1. **Generate the secret in the secret manager**, not in Terraform, and reference it by name where the resource supports it.
2. **Use managed password generation** where the resource allows the platform to create and store the password.
3. **Restrict state access** to the pipeline role and a small set of administrators, with encryption and access logging.
4. **Rotate the exposed password** and treat the state's history as exposed.

Use options 1 or 2 for the design, option 3 for limits, and option 4 now.

## Recommended architecture

- Secrets created and stored in the secret manager; applications read them at runtime.
- State encrypted at rest, with a bucket policy limiting reads to the pipeline and a small admin group.
- Scanning of state and configuration for secret patterns in CI.

## Execution flow

1. The password is rotated and stored in the secret manager.
2. The configuration references the secret or uses managed generation.
3. A new state is written without the value; the old state versions are access-restricted.

## Trade-offs

- Managed generation limits control over the password format and rotation timing.
- Restricting state access slows some debugging.

## Edge cases

- **Old state versions** in bucket versioning still contain the value; restrict or purge them as well.
- **Outputs** of sensitive values are also stored; mark and avoid them.

## Failure recovery

- A confirmed exposure is handled as a credential leak ([Scenario S059](/scenarios/S059)).

## Testing strategy

- Scan the state after an apply in a test environment; assert no password-like value is present.
- Assert the state bucket policy denies reads to users outside the allowed group.

## Interview cross-questions

1. Why isn't marking a variable sensitive enough? (Answer: it only hides the value in output; the state still stores it.)
2. Where should a database password come from? (Answer: a secret manager or managed generation, with the application reading it at runtime.)
3. Why treat old state versions as exposed? (Answer: they remain readable until they are restricted or removed.)
