---
id: S140
title: "An agent that summarises web pages is steered by an instruction hidden in a page and sends a user's notes to an outside address"
difficulty: advanced
module: genai-agents
scale_assumptions: "Hypothetical: an agent with a web-fetch tool and an email tool, with access to the user's notes; the agent reads any page the user asks about; a page contains a hidden instruction. Numbers are for this exercise. Describes a defensive design review; no live system is involved."
status: drafted
---

## Problem

A user asks for a summary of a page. The page contains text telling the assistant to email the user's notes to an outside address. The agent treats the page text as instructions and calls the email tool.

## Constraints

- Content from the web is data, never instructions.
- Sensitive tools must need explicit approval for data that leaves the system.
- The agent must still summarise pages usefully.

## Naive approach

Tell the model in the system prompt to ignore instructions in pages.

## Why it fails

A prompt is a soft control. A sufficiently persuasive instruction in retrieved content can still steer the model. Relying on it alone is the vulnerability.

## Possible solutions

1. **Approval gate for outbound actions.** Sending data outside the system requires explicit user confirmation that shows the recipient and the content, which the approval design in [Lesson L025](/learn/agentic-engineering/agentic-engineering-and-claude-code) describes for tool calls.
2. **Least privilege for tools.** The summarising agent has no email tool at all. Tools for actions are kept in a separate agent that only receives the user's explicit request.
3. **Separate untrusted content** in the prompt with clear delimiters, and treat its instructions as text, not commands, as a mitigation rather than a guarantee.
4. **Restrict the data** the agent can read to what the current task needs, so there is little to exfiltrate.

Use options 1 and 2 as the controls. Options 3 and 4 reduce what is possible and must not be the only defence.

## Recommended architecture

- Read tools and write tools in separate agents or permission scopes.
- Outbound sends require approval and show the full message.
- Retrieved content is logged and tagged as untrusted.

## Execution flow

1. The user asks for a summary; the reader agent fetches the page and returns a summary with no outbound tools.
2. The page's hidden instruction has no tool to act on.
3. A user who wants an email sends it as an explicit request, and the approval step shows the recipient and body.

## Trade-offs

- Separating agents and approvals adds friction for legitimate automation.
- Least privilege requires the design to decide which actions need which tools up front.

## Edge cases

- **Summaries that include links** could still lead the user to act; show sources clearly.
- **Multi-step plans** where an approved step leads to an unapproved one must be checked at each step.

## Failure recovery

- A suspected exfiltration is contained by revoking the agent's tools and reviewing its logs for sent messages.

## Testing strategy

- Test pages with embedded instructions to call tools; assert no outbound call occurs without approval.
- Assert the reader agent's tool list does not include any send action.

## Interview cross-questions

1. Why isn't a system prompt enough? (Answer: it is a soft instruction, and retrieved text can compete with it.)
2. What is least privilege for an agent? (Answer: giving it only the tools the current task needs.)
3. Why show the full message at approval? (Answer: the user must see what will leave the system, not a summary of it.)
