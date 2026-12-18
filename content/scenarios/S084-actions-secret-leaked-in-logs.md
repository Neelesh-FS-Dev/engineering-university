---
id: S084
title: "A deploy token printed in a CI log is visible to everyone with read access to the repository"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: a public open-source repository with CI logs visible to anyone; a debug step echoed an environment variable; the token has deploy rights. Numbers are for this exercise."
status: drafted
---

## Problem

A debug line printed the deploy token into the CI log. Public logs make the token readable by anyone, and the token can change production.

## Constraints

- The token must be treated as compromised immediately.
- Logs must still be useful for debugging without secrets.
- Future accidental output must be contained.

## Naive approach

Delete the log.

## Why it fails

The log may already be copied, cached or indexed. Deleting it does not revoke the token.

## Possible solutions

1. **Revoke and replace the token** first. It is the only action that makes the leaked value useless.
2. **Mask secrets in logs.** CI systems mask values registered as secrets; values derived from them, such as encoded forms, can slip through, so do not depend on masking alone.
3. **Use short-lived credentials** through OIDC federation, so no long-lived deploy token is stored in the repository's secrets.
4. **Review the logs** for other exposed values and audit the token's use.

Use 1 and 4 now. Use 3 as the lasting fix and 2 as a partial control.

## Recommended architecture

- Deployments authenticate with short-lived tokens issued from the CI identity.
- No echo of environment variables in any script; a lint step flags `env` and `printenv` in workflows.
- Repository permissions reviewed so only maintainers can modify workflows.

## Execution flow

1. Revoke the token; the old value stops working.
2. Create the federated trust for the deploy role; update the workflow to request tokens at run time.
3. Audit the token's recent use for unexpected deployments.

## Trade-offs

- Federation takes setup time and needs the cloud provider's support.
- Public logs will still show the leaked value in history; revocation is what makes that harmless.

## Edge cases

- **Pull requests from forks** must not receive secrets; check the workflow's trigger settings.
- **Artifacts** uploaded from the run may contain the token; check them too.

## Failure recovery

- Review the deploy history for changes made with the token during the exposure window.

## Testing strategy

- A workflow test that fails when a secret-like pattern appears in a logged step.
- Confirm the old token is rejected after revocation.

## Interview cross-questions

1. Why is deleting the log insufficient? (Answer: copies exist, and the credential still works.)
2. Why prefer short-lived credentials? (Answer: a leak has a short useful life.)
3. What do fork pull requests need to be careful about? (Answer: code from an untrusted fork must not gain access to secrets.)
