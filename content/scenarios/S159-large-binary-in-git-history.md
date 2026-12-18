---
id: S159
title: "The repository took twenty minutes to clone after someone committed a 600 MB video file and deleted it later"
difficulty: beginner
module: linux-git-nginx
scale_assumptions: "Hypothetical: a repository with 4,000 commits; a 600 MB file was added in one commit and removed three commits later; clones take 20 minutes. Numbers are for this exercise."
status: drafted
---

## Problem

Every new clone downloads the large file from history, even though it was removed long ago. Onboarding is slow, and CI clones are expensive.

## Constraints

- History rewriting disrupts everyone, so it must be weighed.
- Large files must be stored in a suitable place going forward.
- The team must agree on how to handle the old history.

## Naive approach

Delete the file in a new commit.

## Why it fails

The file remains in the history, and every clone downloads it. Deleting the current copy does nothing to the history.

## Possible solutions

1. **Rewrite history** with a tool such as `git filter-repo` to remove the file from every commit, then force-push and ask everyone to re-clone. This is disruptive and must be coordinated.
2. **Use Git LFS** for large files going forward, so the repository stores pointers and the binaries live in a separate store. Git LFS is described in the [Git LFS documentation](https://git-lfs.com/).
3. **Shallow or partial clones** for CI and new developers, so they fetch only what they need.

Use option 2 for the future, option 3 for immediate relief, and option 1 only if the team accepts the rewrite.

## Recommended architecture

- Binary file types tracked with LFS through the repository's attributes.
- A check in CI that rejects new files above a size limit outside LFS.
- A documented procedure for any future history rewrite.

## Execution flow

1. The size check and LFS rules are added so new binaries are stored correctly.
2. CI uses shallow clones to avoid the full history for routine builds.
3. If the team agrees to rewrite, the old file is removed from history in a planned window.

## Trade-offs

- Rewriting history changes commit IDs, which breaks open pull requests and references.
- LFS needs a server and storage budget.

## Edge cases

- **Forks and existing clones** keep the old history until they are re-cloned.
- **Secrets in history** need rotation as well as removal ([Scenario S059](/scenarios/S059)).

## Failure recovery

- A rewrite can be rolled back from a backup of the repository taken before the operation.

## Testing strategy

- A pre-receive or CI check that fails when a file above the limit is committed outside LFS.
- Measure clone time before and after the change in a test copy.

## Interview cross-questions

1. Why doesn't deleting a file shrink the repository? (Answer: Git keeps every version in history, so the object stays reachable.)
2. What does LFS change? (Answer: the repository stores small pointers, and the large content is stored separately.)
3. What is a shallow clone? (Answer: a clone with only recent history, which is faster for builds that do not need it all.)
