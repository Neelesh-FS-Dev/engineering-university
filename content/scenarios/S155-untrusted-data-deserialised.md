---
id: S155
title: "An internal service deserialises objects from a queue that accepts messages from several teams, and a bad message can run arbitrary code"
difficulty: advanced
module: java-jvm
scale_assumptions: "Hypothetical: a Java consumer uses native object deserialisation on messages from a shared queue; any team with write access to the queue can publish; the consumer runs with database credentials. Numbers are for this exercise. Describes a defensive review; no exploit is described here."
status: drafted
---

## Problem

The consumer deserialises incoming bytes into objects with the platform's native serialisation. Native deserialisation can instantiate classes that the application does not expect, and a crafted message can cause unintended behaviour in the consumer.

## Constraints

- Messages from other teams must be processed.
- The consumer must not run with more privilege than it needs.
- The change must be compatible with existing producers, or the migration must be planned.

## Naive approach

Add a filter that blocks some class names.

## Why it fails

Blocklists of classes are incomplete. New gadget classes appear in libraries, and the filter must keep up with every dependency on the classpath.

## Possible solutions

1. **Stop using native deserialisation** for untrusted input. Use a data format such as JSON with a schema, parsed into plain data classes with no behaviour on read. The [OWASP deserialisation cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Deserialization_Cheat_Sheet.html) recommends this.
2. **Allow-list the types** only where native serialisation must stay, using the platform's filtering mechanism as a layer of defence, not the only one.
3. **Least privilege** for the consumer's credentials, so a compromise reaches less.
4. **Authenticate producers** on the queue, so only known services can publish.

Use options 1 and 4 as the core, option 3 to limit impact, and option 2 only as a temporary layer while migrating.

## Recommended architecture

- Messages in a versioned schema, parsed into simple data records.
- Producers have their own queue credentials; the consumer reads only.
- Consumer database role limited to the tables it writes.

## Execution flow

1. A producer publishes a message in the schema; the consumer validates it against the schema before mapping.
2. Invalid messages go to a dead-letter queue for review, not into processing.
3. The consumer's role can write only to its tables, so a failure reaches little.

## Trade-offs

- Migrating producers takes coordination across teams.
- Schemas need versioning and compatibility rules.

## Edge cases

- **Messages in the old format** during migration: accept them only from producers whose migration is complete, or through a bridge that converts them without native deserialisation.
- **Size limits** on messages prevent resource exhaustion during parsing.

## Failure recovery

- A suspected bad message is isolated, the consumer's access reviewed, and the producer identified from queue logs.

## Testing strategy

- Send messages that do not match the schema; assert they are rejected without being instantiated.
- Assert the consumer's database role cannot write outside its tables.

## Interview cross-questions

1. Why is native deserialisation risky with untrusted input? (Answer: it can create objects of classes the application did not choose, and some of those classes do work during creation.)
2. Why are blocklists weak? (Answer: the set of dangerous classes changes with dependencies, so the list is always behind.)
3. What does schema validation give? (Answer: the message is checked for shape before any mapping happens.)
