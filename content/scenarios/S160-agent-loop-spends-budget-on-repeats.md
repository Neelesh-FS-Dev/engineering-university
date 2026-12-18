---
id: S160
title: "An agent calls the same search tool forty times in a row and exhausts the daily model budget on one question"
difficulty: intermediate
module: genai-agents
scale_assumptions: "Hypothetical: an agent loop with a maximum of 50 steps and no per-step cost check; the search tool returns empty results for a poorly phrased question; the daily budget is shared by all users. Numbers are for this exercise."
status: drafted
---

## Problem

For one user's question, the agent keeps calling the search tool with nearly identical queries, getting empty results each time. It runs most of its step budget, and the cost for that session is many times a normal answer. Other users are rate limited by the shared budget.

## Constraints

- Each request must have a cost ceiling.
- Useful answers must still be possible for hard questions.
- Repeated, unproductive calls must be detected.

## Naive approach

Raise the step limit so the agent can keep trying.

## Why it fails

More steps spend more budget on the same failure. The limit that matters is cost and progress, not the number of attempts.

## Possible solutions

1. **Per-request cost budget** in tokens and tool calls, checked before each model call, with a clear stop when reached.
2. **Detect repeated tool calls** with the same or near-identical arguments and return the previous result with a note, or stop.
3. **Stop on no progress**, when several consecutive tool results add no new information.
4. **Return a partial answer** that explains what was tried, rather than continuing.

Use all four. The budget bounds the worst case, repeat detection catches the loop early, and the partial answer gives the user something useful.

## Recommended architecture

- Agent loop tracks cost and recent tool calls for each request.
- Tool results are compared for novelty before the next step.
- Budgets set per product tier and monitored across users.

## Execution flow

1. The agent calls search; the result is empty. It calls again with a similar query; the loop detects the near-duplicate.
2. The loop stops the repeat and asks the model to answer with what it has, or to ask the user a clarifying question.
3. The response states what was searched and what was not found.

## Trade-offs

- Repeat detection can block a legitimate retry with a different wording; use similarity thresholds, not exact matching.
- Stopping early can give an incomplete answer; the user is told.

## Edge cases

- **Tools that return changing results** over time, such as live data, may look like repeats; consider the result, not just the arguments.
- **Budget exhaustion mid-tool-call** must not leave the tool's side effects half done.

## Failure recovery

- A user who hit the budget can continue in a new request, with the cost shown.

## Testing strategy

- A fake search tool that returns empty results; assert the loop stops within the repeat threshold and within the budget.
- Assert the budget check prevents a model call once the ceiling is reached.

## Interview cross-questions

1. Why limit cost rather than only steps? (Answer: a step can be cheap or very expensive, and cost is what the business pays.)
2. How do you detect a repeat? (Answer: comparing tool names and arguments, with a similarity measure for near-duplicates.)
3. Why return what was tried? (Answer: it gives the user a useful outcome and shows where the search failed.)
