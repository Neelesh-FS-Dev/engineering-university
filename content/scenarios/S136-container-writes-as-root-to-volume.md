---
id: S136
title: "A container running as root writes files into a host directory that other services read, and a bad file breaks them"
difficulty: intermediate
module: containers-kubernetes
scale_assumptions: "Hypothetical: a container mounts a host path shared with other services; the process runs as UID 0; a bug writes a malformed file that other services parse. Numbers are for this exercise. Docker and Kubernetes were not run in this repository; behaviour is described from their documentation."
status: drafted
---

## Problem

A service writes export files into a shared directory. The files are owned by root with mode 644, so any process on the host can read them and, through the shared path, other containers can write over them. A malformed file from a bug breaks two consumers.

## Constraints

- The writer must not run with more privilege than it needs.
- Consumers must not be able to corrupt each other's inputs.
- The shared path must still work.

## Naive approach

Run `chmod 777` on the directory.

## Why it fails

It lets everything write to everything. The problem is the trust model, not the permission bits.

## Possible solutions

1. **Run as a non-root user** with a fixed UID, and give that UID write access only to its own output directory.
2. **Separate directories per writer**, with read-only mounts for consumers. A consumer mounts the path read-only, so it cannot change the file.
3. **Write to a temporary name and rename** when the file is complete, so consumers never read a partial file.
4. **Validate output** before publishing, so a malformed file is never visible to consumers.

Use all four. Least privilege and read-only mounts limit who can touch what, and the rename plus validation keep bad or partial files out of sight.

## Recommended architecture

- Container runs with a non-root UID and a read-only root filesystem.
- A writable volume used only for output, mounted read-only in consumers.
- Export job writes to a temporary file, validates, then renames.

## Execution flow

1. The job writes `export.tmp`, validates the contents, and renames to `export.json`.
2. Consumers mount the directory read-only and read only completed files.
3. A malformed output fails validation and is never published.

## Trade-offs

- A non-root user may need adjusted ownership of volumes; set it at build time.
- Read-only mounts stop consumers from cleaning up; a separate job handles cleanup.

## Edge cases

- **Host path mounts** tie the container to a machine; prefer managed volumes.
- **Rename across filesystems** is not atomic; keep the temporary file on the same volume.

## Failure recovery

- The last good export remains in place if validation fails; consumers keep working on it.

## Testing strategy

- Run the container and assert the process UID is not 0 and the root filesystem is read-only.
- Write an invalid export in a test and assert consumers never see it.

## Interview cross-questions

1. Why is root in a container dangerous? (Answer: a compromise or a bug runs with more privilege than the task needs, and mounted paths inherit that access.)
2. Why write then rename? (Answer: rename within one filesystem replaces the file in one step, so readers see either the old or the new file.)
3. What does a read-only mount protect? (Answer: consumers cannot modify the file they read.)
