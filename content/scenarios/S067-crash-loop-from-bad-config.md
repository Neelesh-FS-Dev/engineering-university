---
id: S067
title: "A config change crashes every instance on startup and the rollback also fails"
difficulty: advanced
module: cicd-observability
scale_assumptions: "Hypothetical: 30 instances across three zones; the config is read from a central store at startup; a rollback needs the previous config version, which was deleted by a cleanup job after 7 days. Numbers are for this exercise."
status: drafted
---

## Problem

A config change sets a value that the service cannot parse. Every instance fails at startup and restarts in a loop. Rolling back the code does not help, because the new config is read at startup regardless of code version, and the previous config is gone.

## Constraints

- A bad config must not take down the whole fleet.
- Rollback must restore a known good state within minutes.
- Config history must be kept for as long as it might be needed.

## Naive approach

Roll back the code deployment.

## Why it fails

The old code reads the same config store, which now holds the bad value. The rollback does not change what is read. Without the old config version, there is nothing to restore.

## Possible solutions

1. **Validate config on write** with the same schema the service uses at startup, so the bad value is refused before it is stored.
2. **Staged config rollout**: a change goes to one instance or zone first, and the rest follow only if it runs for a set time.
3. **Keep config history** with versions and a retention that exceeds the longest rollback window, and a one-step restore.
4. **Fail safe at startup**: when a config value is invalid, the service keeps the last known good value if one exists on disk, and reports the error.

Use 1 and 3 always. Use 2 for risky settings and 4 as a last defence.

## Recommended architecture

- Schema shared between the writer and the service, in one package.
- Config versions retained for 90 days.
- A restore command that sets the store to a named version and records who did it.

## Execution flow

1. A change with an invalid value is refused by the validator before it is saved.
2. If a valid but wrong value is saved, it reaches one zone first; the health check reports errors there.
3. The on-call restores the previous version from history; instances pick it up on their next start or on reload.

## Trade-offs

- Validation keeps the schema in sync with the service; a mismatch allows bad values through.
- Keeping a last-known-good file adds local state that can be stale.

## Edge cases

- **Instances that already failed** need a restart after the restore.
- **Secrets in config history** must be encrypted and access-controlled.

## Failure recovery

- A postmortem asks why the cleanup job deleted the version that was needed; the retention rule is changed.

## Testing strategy

- A test that refuses an invalid config write.
- A drill: restore a previous version in staging and assert instances start within the target time.

## Interview cross-questions

1. Why doesn't rolling back code fix a config problem? (Answer: the bad value is still in the store and is read by any code version.)
2. Why validate on write? (Answer: the error is caught where the change is made, not in production startup.)
3. What is last-known-good? (Answer: the most recent config that loaded successfully, kept so a later bad value does not stop the service.)
