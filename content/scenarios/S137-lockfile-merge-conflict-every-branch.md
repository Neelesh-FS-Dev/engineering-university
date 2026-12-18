---
id: S137
title: "Every pull request conflicts in the lockfile, and engineers resolve it by hand and break dependencies"
difficulty: beginner
module: linux-git-nginx
scale_assumptions: "Hypothetical: a repository with 40 developers and 15 open pull requests at a time; the lockfile is about 9,000 lines; developers resolve conflicts by editing the file. Numbers are for this exercise."
status: drafted
---

## Problem

Every merge conflicts in the lockfile. Developers resolve conflicts by hand, and some resolutions produce a lockfile that does not match the manifest, so installs differ between machines.

## Constraints

- The lockfile must match the manifest after every merge.
- Resolution must be quick and repeatable.
- The team must not lose dependency changes made in other branches.

## Naive approach

Accept one side of the conflict and continue.

## Why it fails

Accepting one side drops the other branch's dependency changes. Hand edits to a generated file introduce versions that no tool produced.

## Possible solutions

1. **Regenerate the lockfile** after resolving the manifest conflicts, using the package manager's install command, rather than editing its text.
2. **Merge driver** for the lockfile that regenerates it during merge, configured in the repository. Git supports custom merge drivers through its attributes mechanism; see the [Git attributes documentation](https://git-scm.com/docs/gitattributes).
3. **Check in CI** that the lockfile matches the manifest, so a bad resolution fails before merge.

Use options 1 and 3 for the process and option 2 to automate it.

## Recommended architecture

- A documented resolution step: resolve the manifest, run the install, commit the regenerated lockfile.
- A CI check that runs the install in frozen mode, which fails when the lockfile does not match.
- Optional merge driver for the lockfile.

## Execution flow

1. A merge conflicts on the lockfile; the developer resolves the manifest first.
2. They run the install command, which regenerates the lockfile consistently.
3. CI runs a frozen install; the build passes only when the lockfile matches.

## Trade-offs

- Regeneration can change unrelated versions; review the diff for surprises.
- A merge driver must be set up on every developer machine; document it or commit it in the repository's configuration.

## Edge cases

- **Two branches upgrading the same package** to different versions: the install chooses one that satisfies both, or fails, which is correct.
- **Lockfile from a different package manager version** can reorder content; pin the tool version.

## Failure recovery

- If a bad lockfile reached the main branch, revert the merge commit and regenerate from the manifest.

## Testing strategy

- A CI step that runs a frozen install and fails on mismatch.
- A test merge of two branches that change different dependencies; assert the regenerated lockfile installs cleanly.

## Interview cross-questions

1. Why not edit a lockfile by hand? (Answer: it is generated, so hand edits can describe versions no tool would produce.)
2. What does a frozen install check? (Answer: that the lockfile matches the manifest and is not changed by the install.)
3. What is a merge driver? (Answer: a custom program Git runs to resolve a file's conflicts, configured per file type.)
