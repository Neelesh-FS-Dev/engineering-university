---
id: S042
title: "A deletion request removes the user row but the data lives in five other places"
difficulty: advanced
module: databases
scale_assumptions: "Hypothetical: a user's data exists in the primary database, a search index, a cache, object storage for attachments, and analytics exports; a deletion request must complete within 30 days. Numbers are for this exercise."
status: drafted
---

## Problem

A user asks for their data to be deleted. The team deletes the user row. Weeks later, an audit finds the email address in the search index, in backups, in an analytics export and in cached responses.

## Constraints

- All personal data must be deleted or irreversibly anonymised within the legal deadline.
- Deletion must be verifiable and recorded.
- Backups cannot be edited in place.

## Naive approach

Run `DELETE FROM users WHERE id = $1`.

## Why it fails

The data is copied into other systems that the deletion does not reach. Foreign keys may cascade in some tables and not others. Backups hold deleted data until they expire.

## Possible solutions

1. **Data map.** A registry of every system that stores personal data, with the deletion method for each.
2. **Deletion as an event.** A deletion request is an event that each system consumes, removing or anonymising its copy, with a receipt per system ([Lesson L013](/learn/microservices-events/microservices-sagas-and-the-outbox)).
3. **Crypto-shredding for backups.** Encrypt per-user data with a key that is deleted on request, so the backup copy becomes unreadable.

Use all three. The data map finds the copies, events propagate the deletion, and crypto-shredding handles backups that cannot be edited.

## Recommended architecture

- Personal data stored under a per-user encryption key where feasible.
- A deletion workflow with a saga and a receipt per system; a system that fails is retried and escalated.
- Search and analytics pipelines consume the same deletion events.

## Execution flow

1. A deletion request is recorded with a timestamp and identity verification.
2. The workflow publishes `user.deleted`; each system confirms its removal.
3. The user's key is destroyed, rendering encrypted backup copies unreadable.
4. A report lists each system and its confirmation time.

## Trade-offs

- Per-user keys add key management and make some queries more complex.
- Anonymisation keeps aggregate data useful but needs a clear definition of what counts as anonymous.

## Edge cases

- **Legal holds** may require retaining some data; record the exception and its basis.
- **Data copied into logs.** Log retention rules and redaction must cover them.

## Failure recovery

- A system that cannot confirm deletion is escalated to a person with a deadline.

## Testing strategy

- End-to-end test: create a user with data in every system, delete, and assert no system returns the identifier.
- Assert crypto-shredded backup records cannot be decrypted after the key is removed.

## Interview cross-questions

1. Why is `DELETE` on one table not enough? (Answer: personal data is copied to other systems that the delete does not reach.)
2. How can you delete from a backup? (Answer: you usually cannot; crypto-shredding makes the copy unreadable.)
3. What is a data map? (Answer: a maintained list of systems, the personal data they hold, and how each is deleted.)
