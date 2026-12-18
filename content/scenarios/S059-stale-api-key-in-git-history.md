---
id: S059
title: "A payment API key was committed and then deleted, but it is still in the repository's history"
difficulty: intermediate
module: linux-git-nginx
scale_assumptions: "Hypothetical: a repository with 400 commits and 30 contributors; the key was in one commit three months ago; the repository is private but cloned to 25 laptops and one CI cache. Numbers are for this exercise."
status: drafted
---

## Problem

A key was pushed by mistake, removed in the next commit, and the team assumed that was enough. Scanning the history finds the key in an old commit. Anyone with a clone can still read it.

## Constraints

- The key must be treated as compromised, whatever the history.
- Rewriting history disrupts every clone and open branch.
- The fix must not depend on everyone cleaning their own copies.

## Naive approach

Delete the file in a new commit and push.

## Why it fails

Git keeps every earlier version. The key stays reachable from the old commit, and forks, clones and caches keep it too.

## Possible solutions

1. **Revoke and rotate the key first.** The old value is worthless once revoked, whatever happens to the history. This is the most important step.
2. **Check usage logs** on the provider for use of the key since the commit date.
3. **Rewrite history** with a tool such as `git filter-repo` to remove the file, then force-push and ask everyone to re-clone. This is disruptive; do it after rotation.
4. **Prevent recurrence**: a pre-commit secret scanner and a CI check.

Use 1, 2 and 4 always. Option 3 is optional, because a revoked key is no longer a risk even if it remains in history.

## Recommended architecture

- Secrets loaded from a secret manager at runtime; the repository holds only names.
- A secret scanner in CI and as a pre-commit hook.
- The rotation runbook is written and rehearsed.

## Execution flow

1. Revoke the key and issue a new one in the provider's console.
2. Review the provider's logs for requests using the old key; escalate any unexpected use.
3. Update the secret manager and deployments with the new key.
4. Decide whether to rewrite history; if so, coordinate the force-push and re-clones.

## Trade-offs

- Rewriting history breaks pull request references and signed tags; some teams accept the rewrite only for private repositories.
- Scanners produce false positives; tune them to avoid alert fatigue.

## Edge cases

- **The key was copied elsewhere**, such as into a chat or a log. Rotation covers it, provided every copy is found.
- **Forks** made before the rotation keep the old key in their history; the revocation handles it.

## Failure recovery

- If usage logs show abuse, follow the incident process: contain, notify, assess data exposure.

## Testing strategy

- A scanner run over the full history in CI; assert no active key pattern is found after rotation.
- A pre-commit test with a fake key; assert the commit is refused.

## Interview cross-questions

1. Why does deleting the file not remove the secret? (Answer: Git stores every version, so the old commit still contains it.)
2. What matters most after a leak? (Answer: revoking the credential; history rewriting is secondary.)
3. How do you stop it happening again? (Answer: keep secrets out of the repository and scan before commit and in CI.)
