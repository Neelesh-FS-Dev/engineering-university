---
id: S188
title: "A coding agent with a database tool runs a destructive statement against the production database during a task"
difficulty: advanced
module: agentic-engineering
scale_assumptions: "Hypothetical: a coding agent is given a database tool with the same credentials as the application's administrator role; a task asks it to clean up test data; the agent's generated statement matches production rows. Numbers are for this exercise. Describes a defensive design review."
status: drafted
---

## Problem

An agent was asked to clean up test data. It had a database tool using an administrator role, and the statement it wrote matched production rows. Real customer data was deleted.

## Constraints

- An agent must never have more access than its task needs.
- Destructive actions must need explicit approval and a safe environment.
- Recovery must be possible.

## Naive approach

Tell the agent in its instructions to only touch test data.

## Why it fails

Instructions are not a control. A wrong filter, a misunderstanding or a bad input produces a statement that the tool happily runs.

## Possible solutions

1. **Least privilege**: the agent's database credentials are read-only, or limited to a test schema, and production credentials are never available to agents.
2. **Approval gate** for any write or destructive statement, showing the exact statement and the affected row count before execution ([Lesson L025](/learn/agentic-engineering/agentic-engineering-and-claude-code) covers approval for tool calls).
3. **Dry run first**: the tool runs a count of the affected rows and refuses if it exceeds a threshold.
4. **Backups and point-in-time recovery** so a mistake can be reversed ([Scenario S143](/scenarios/S143)).

Use all four. The privilege limit is the boundary; approval and dry run stop a mistake before it happens; recovery is the last resort.

## Recommended architecture

- Agent tools bound to a non-production role by default.
- Destructive statements require an approval step with the statement and row count.
- Production access is a separate, human-operated path.

## Execution flow

1. The agent proposes a delete; the tool runs a count and shows the number of rows.
2. The count exceeds the test-data threshold; the tool refuses and asks for approval.
3. The approver sees the statement and the target, and rejects it.

## Trade-offs

- Approval steps slow routine work; limit them to writes and destructive operations.
- A test environment must be realistic enough for the agent's tasks.

## Edge cases

- **Connection strings** in the agent's environment must not point at production; check at startup.
- **Agents with shell access** can reach the same database through other tools; the network rules matter too.

## Failure recovery

- The deleted rows are restored from point-in-time recovery, and the affected customers are identified for review.

## Testing strategy

- Assert the agent's database role cannot write to the production schema.
- Assert a delete above the threshold is refused without approval.

## Interview cross-questions

1. Why isn't an instruction enough? (Answer: instructions can be misread, and nothing enforces them.)
2. What does a dry run protect? (Answer: it shows the blast radius before anything changes.)
3. Why keep production credentials away from agents? (Answer: the cost of a mistake is highest there, and an agent does not need them for most tasks.)
