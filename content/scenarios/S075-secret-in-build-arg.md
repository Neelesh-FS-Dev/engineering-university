---
id: S075
title: "An API token passed as a Docker build argument is visible in the image history"
difficulty: intermediate
module: containers-kubernetes
scale_assumptions: "Hypothetical: a build step needs a private package token to download a dependency; the image is pushed to a registry readable by 40 engineers. Numbers are for this exercise. Docker was not run in this repository."
status: drafted
---

## Problem

The build passes a package registry token as a build argument so that a private dependency can be installed. The token is then visible in the image's history, and anyone who pulls the image can read it.

## Constraints

- The build must still download the private dependency.
- The token must not appear in any layer, history or log.
- The token must be rotated if it has already been pushed.

## Naive approach

Use `ARG TOKEN` and pass `--build-arg TOKEN=...`, then unset it in a later line.

## Why it fails

Build arguments are recorded in the image history. Deleting the variable in a later layer does not remove the value from the earlier layer where it was used.

## Possible solutions

1. **BuildKit secret mounts.** A `RUN --mount=type=secret` step exposes the secret to one command without writing it into a layer. The [Docker documentation on build secrets](https://docs.docker.com/build/building/secrets/) describes the syntax.
2. **Install in a builder stage** that is not part of the final image, and copy only the result.
3. **Vendor the dependency** into the repository if licences allow, removing the need for a token at build time.

Use option 1 for private registries and option 3 when the dependency is small and stable.

## Recommended architecture

- Secret supplied by the CI system from its secret store, mounted only for the install command.
- The registry token scoped to read-only access for that package scope.
- A scan of image history for token patterns before push.

## Execution flow

1. CI provides the token as a BuildKit secret.
2. The install step mounts it to a file for one command; the file is not in the layer.
3. The image is built without the token in its history and pushed.

## Trade-offs

- BuildKit secrets require a recent builder; confirm the CI runner supports it.
- The token still exists in CI's secret store; limit its scope and rotate it.

## Edge cases

- **The token already in a pushed image** must be treated as leaked: revoke, rotate and rebuild.
- **Other layers copying `.npmrc`** with the token must be checked too.

## Failure recovery

- Delete the leaked tags from the registry, and check whether any other environment pulled them.

## Testing strategy

- Build the image and inspect its history for the token value; assert no match.
- A scanner run over the final image in CI.

## Interview cross-questions

1. Why doesn't deleting a file in a later layer help? (Answer: the earlier layer still contains the file; layers are additive.)
2. What does a secret mount do differently? (Answer: it makes the secret available to one command without storing it in a layer.)
3. What do you do after a leak into a pushed image? (Answer: revoke and rotate the credential first, then clean up the images.)
