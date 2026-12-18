---
id: S074
title: "A container image is 1.2 GB, so deploys take eleven minutes and scaling is slow"
difficulty: intermediate
module: containers-kubernetes
scale_assumptions: "Hypothetical: a Node service image with build tools, a full dependency tree and test files; nodes pull images on scale-out; the target size is under 200 MB. Numbers are for this exercise. Docker was not run in this repository; the layer behaviour is described from the Docker documentation."
status: drafted
---

## Problem

The service image is 1.2 GB. A new node takes minutes to pull it, so scaling out during a traffic spike is too slow, and each deploy uploads a large image to the registry.

## Constraints

- The runtime behaviour must not change.
- Builds must stay reproducible.
- The fix must keep build tools out of the final image.

## Naive approach

Compress the image with a different base layer.

## Why it fails

Compression at the registry does not reduce the layers the node must unpack. The image still carries compilers, test fixtures and dev dependencies that the service never uses.

## Possible solutions

1. **Multi-stage build.** Install and build in a builder stage; copy only the production output and production dependencies into a slim runtime image.
2. **Smaller base image** with only the runtime, pinned by digest.
3. **Exclude unneeded files** with a `.dockerignore`, so test folders and local config do not enter the build context.
4. **Order layers** so dependency installation is cached when only source changes.

Use all four. Option 1 removes most of the size, options 3 and 4 speed builds, and option 2 reduces the attack surface.

## Recommended architecture

- Builder stage installs all dependencies and runs the build.
- Runtime stage installs production dependencies only, as a non-root user.
- Base image pinned by digest and updated on a schedule.

## Execution flow

1. Build installs dependencies with the lock file copied first, so the layer caches.
2. Build output is copied into the runtime stage with production dependencies.
3. The image is tagged with the commit SHA and pushed; nodes pull only the layers they lack.

## Trade-offs

- A smaller base image may lack a library a native module needs; test the runtime stage.
- Pinning digests needs an update process, or security patches are missed.

## Edge cases

- **Native dependencies** that compile during install need build tools in the builder only.
- **Secrets copied into a layer** remain in the image history even if deleted later; see [Scenario S059](/scenarios/S059).

## Failure recovery

- If the slim image fails at runtime, the previous image tag is still in the registry for rollback.

## Testing strategy

- Assert the final image's size is under the target and that it contains no compiler binaries.
- Run the test suite against the runtime image's configuration.

## Interview cross-questions

1. Why does a multi-stage build help? (Answer: build tools stay in an earlier stage that is not shipped.)
2. Why copy the lock file before the source? (Answer: the dependency layer is reused until the lock file changes.)
3. Why pin the base by digest? (Answer: a tag can change underneath you; a digest identifies one exact image.)
