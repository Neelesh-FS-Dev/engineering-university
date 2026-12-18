---
id: S080
title: "Every CI build is a full rebuild because a timestamp in the build output changes each run"
difficulty: intermediate
module: cicd-observability
scale_assumptions: "Hypothetical: a build that embeds the build time into a generated file; the build cache is keyed by input hashes; the full build takes 14 minutes and the cache would make it about 2 minutes. Numbers are for this exercise."
status: drafted
---

## Problem

The build cache never hits. A generated file records the build time, so its output changes on every run even when no source changed. Anything depending on that file rebuilds.

## Constraints

- Build metadata must still be available to users.
- Builds of the same source must produce the same artifacts where possible.
- The fix must keep the release information accurate.

## Naive approach

Disable the cache for the release pipeline.

## Why it fails

It makes the pipeline slow for every change. The real problem is an input that is not part of the source, which should not be in the cached output at all.

## Possible solutions

1. **Move the build time out of cached artifacts**, into the release metadata attached at packaging time, after the cached build.
2. **Use the commit SHA** as the build identity, since it changes only with the source.
3. **Use a reproducible-build setting** that sets timestamps from the source's commit date, where the toolchain supports it, as the [Reproducible Builds project](https://reproducible-builds.org/docs/source-date-epoch/) describes.

Use option 1 with option 2 for the identity. Option 3 applies when the toolchain supports it.

## Recommended architecture

- Build outputs depend only on source and lock files.
- Release metadata (time, SHA, version) added in a packaging step that is not cached.
- Cache key includes the tool version and the lock file hash.

## Execution flow

1. CI restores the cache keyed by lock file and source hashes.
2. The build produces identical output for an unchanged source.
3. The packaging step adds the time and SHA to the release, without invalidating the build.

## Trade-offs

- Build time shown in the artifact becomes the packaging time, not the compile time; document it.
- Reproducible settings can differ between toolchain versions; pin them.

## Edge cases

- **Cache corruption** can produce subtly wrong output; include a clean-build job on a schedule.
- **Cache size limits** evict old entries; monitor the hit rate.

## Failure recovery

- If a cache entry is suspect, invalidate it by changing its key version rather than deleting files on runners.

## Testing strategy

- Build the same commit twice and assert identical artifact hashes.
- Measure the cache hit rate for a change to a single file.

## Interview cross-questions

1. Why does a timestamp break caching? (Answer: the cache key is the input, and the timestamp is an output that changes the output hash.)
2. What is reproducible builds? (Answer: the same source always produces the same artifact bytes.)
3. Where should release metadata go? (Answer: in a step after the cached build, so it does not affect the cache.)
