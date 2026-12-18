---
id: S191
title: "Every image build uploads 2 GB to the Docker daemon because the build context includes local dependencies"
difficulty: beginner
module: containers-kubernetes
scale_assumptions: "Hypothetical: a repository where developers' local node_modules and build output sit in the project folder; the build context is the whole folder; CI builds take 9 minutes, about 7 of them sending the context. Numbers are for this exercise. Docker was not run in this repository."
status: drafted
---

## Problem

Each build sends the entire project folder to the build engine, including locally installed dependencies and build output that the image rebuilds anyway. Most of the build time is spent transferring files the image does not use.

## Constraints

- The image must still contain everything it needs.
- Local files that are secrets must stay out of the context.
- The fix must work in CI and on laptops.

## Naive approach

Increase the CI machine size.

## Why it fails

A faster machine shortens the transfer slightly, but the context keeps growing as the project does, and the same files are still sent.

## Possible solutions

1. **Add a `.dockerignore`** that excludes dependency folders, build output, version control data, and local environment files.
2. **Install dependencies inside the build** from the lock file, so the image does not depend on the local folder.
3. **Keep the context small by design**, with the Dockerfile in a dedicated folder that holds only what the build needs.

Use option 1 immediately and option 2 for correctness. Option 3 is good hygiene for larger repositories.

## Recommended architecture

- `.dockerignore` lists dependency folders, build outputs, `.git`, and `.env` files.
- The Dockerfile installs dependencies from the lock file inside the build.
- A CI check that the context size stays under a limit.

## Execution flow

1. The build reads `.dockerignore` and sends only the source and manifests.
2. The dependency install step runs inside the image build and is cached by the lock file.
3. The build time falls to the work that is actually needed.

## Trade-offs

- Excluding files that the build needs causes confusing failures; keep the list reviewed.
- Installing inside the build repeats work when the lock file changes; layer caching handles most of it ([Scenario S074](/scenarios/S074)).

## Edge cases

- **Environment files** excluded from the context must be supplied at runtime or through build secrets ([Scenario S075](/scenarios/S075)).
- **Generated code** the build needs must be generated inside the build, or included deliberately.

## Failure recovery

- A build that fails after the change points to a missing file; the exclusion list is adjusted with the file added back.

## Testing strategy

- Measure the context size before and after; assert it is under the limit.
- Build the image from a clean checkout and assert it runs.

## Interview cross-questions

1. What is a build context? (Answer: the set of files the build engine receives from the client.)
2. What does `.dockerignore` do? (Answer: it excludes matching files from the context before it is sent.)
3. Why install inside the build? (Answer: the image then does not depend on what happens to be in a developer's folder.)
