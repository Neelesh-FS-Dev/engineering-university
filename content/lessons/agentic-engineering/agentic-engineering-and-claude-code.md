---
id: L025
slug: agentic-engineering-and-claude-code
module: agentic-engineering
order: 1
day: 25
title: "Agentic engineering: tool loops, guardrails and working with Claude Code"
summary: "How an agent is a loop around a model that either answers or calls a tool; the guardrails that make the loop safe (step limits, unknown-tool refusal, approval gates, errors fed back as results); how to use Claude Code's permissions and non-interactive mode responsibly; and how to evaluate agent work. The loop is implemented in src/lib/agent-loop.ts and tested with a scripted model; no live model call was made in this lab."
difficulty: advanced
prerequisites: [L023, L012, L021]
tags: [agents, tool-use, guardrails, approval, claude-code, permissions, mcp, evaluation, human-in-the-loop, agentic-engineering]
related: [L023, L021, L020]
status: drafted
quiz:
  - question: "What is the minimum structure of an agent loop?"
    options:
      - "A single model call with no tools."
      - "A loop where the model either returns a final answer or requests a tool, the tool's result is added to the conversation, and the model is called again."
      - "A cron job that runs the model every minute."
      - "A database trigger."
    answer: 1
    explanation: "The loop repeats model turns until the model answers. Each tool result is fed back so the next turn can use it. Without a step limit, the loop can run forever."
  - question: "Why should an agent's tool errors be returned to the model as results instead of thrown?"
    options:
      - "Throwing makes the model faster."
      - "The model can see the failure and try another approach, while the loop keeps control and can stop on its own limits."
      - "Errors are not allowed in tools."
      - "It hides the error from the logs."
    answer: 1
    explanation: "A tool failure is information the model can act on. Converting it to a result keeps the loop running in a controlled way, instead of crashing mid-task."
  - question: "Which Claude Code flag restricts which tools the session may use in non-interactive mode?"
    options:
      - "--model"
      - "--allowedTools (and --disallowedTools to block tools)"
      - "--resume"
      - "--output-format"
    answer: 1
    explanation: "--allowedTools and --disallowedTools control tool permissions. --permission-mode sets the overall mode. These were checked in the installed CLI's help text."
interview:
  - question: "How do you decide which actions an agent may take without asking a human?"
    level: advanced
    answer: "Classify each tool by its effect. Reading public or non-sensitive data can be automatic. Writes that are reversible within the system (drafting, creating a branch) can be automatic with logging. Actions that spend money, send messages to people, delete data or change permissions need explicit approval, shown to the human with the exact arguments. Enforce this in the loop and the tool layer, not only in the prompt, because a model can be persuaded to skip a prompt instruction. Log every call with its arguments and result."
    signal_source: author
    follow_ups:
      - "Why is an instruction in the prompt not a security control?"
      - "How do you handle an approval that a user approves without reading?"
  - question: "How do you evaluate an agent that writes code?"
    level: advanced
    answer: "Define tasks with a checkable outcome: the tests pass, the type check passes, the diff touches only allowed files, and a reviewer accepts it. Run the agent on a fixed set of tasks several times, because outcomes vary, and record success rate, steps used, cost and time. Check the diff, not only the test result, because an agent can make tests pass by weakening them. Measure what happens after acceptance, such as defects found later."
    signal_source: author
    follow_ups:
      - "How do you detect an agent that edits tests to pass?"
      - "How many runs are enough to compare two versions?"
  - question: "What is the difference between a workflow and an agent?"
    level: intermediate
    answer: "A workflow is a predefined sequence of steps where the code decides the order and the model fills in content at fixed points. An agent lets the model decide which step to take next, using tools, until it finishes. Workflows are more predictable, cheaper to test and easier to secure. Use an agent only when the number and order of steps cannot be known in advance, and keep its tools and step count bounded."
    signal_source: author
    follow_ups:
      - "Give an example of a task that suits a workflow better."
      - "What bounds should an agent always have?"
references:
  - title: "Building effective agents"
    source: Anthropic Engineering
    url: https://www.anthropic.com/engineering/building-effective-agents
    type: article
    difficulty: intermediate
    why: "When to use a fixed workflow versus an agent, and the patterns for each."
  - title: "Writing effective tools for agents"
    source: Anthropic Engineering
    url: https://www.anthropic.com/engineering/writing-tools-for-agents
    type: article
    difficulty: intermediate
    why: "How tool names, descriptions and results shape what the model does with them."
  - title: "Effective context engineering for AI agents"
    source: Anthropic Engineering
    url: https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents
    type: article
    difficulty: advanced
    why: "What to keep in an agent's context across steps, and how to limit growth."
  - title: "Tool use with Claude"
    source: Anthropic documentation
    url: https://docs.anthropic.com/en/docs/build-with-claude/tool-use/overview
    type: official-docs
    difficulty: intermediate
    why: "The tool-use request and result shapes the model adapter must map to."
  - title: "Claude Code overview"
    source: Anthropic documentation
    url: https://docs.claude.com/en/docs/claude-code/overview
    type: official-docs
    difficulty: beginner
    why: "What Claude Code is and how it is run interactively and non-interactively."
  - title: "Claude Code permissions"
    source: Anthropic documentation
    url: https://docs.claude.com/en/docs/claude-code/permissions
    type: official-docs
    difficulty: intermediate
    why: "How tools are allowed or denied and how permission rules are written."
  - title: "Claude Code hooks"
    source: Anthropic documentation
    url: https://docs.claude.com/en/docs/claude-code/hooks
    type: official-docs
    difficulty: advanced
    why: "Commands that run at session events, which can enforce checks outside the model."
  - title: "Claude Code subagents"
    source: Anthropic documentation
    url: https://docs.claude.com/en/docs/claude-code/sub-agents
    type: official-docs
    difficulty: intermediate
    why: "Delegating work to agents with their own instructions and tool sets."
  - title: "Model Context Protocol"
    source: Model Context Protocol
    url: https://modelcontextprotocol.io/
    type: official-docs
    difficulty: intermediate
    why: "The open protocol for exposing external tools and data to agents."
---

## What is it

An agent is a program that uses a language model to decide what to do next. The model sees the task and the results of earlier actions, and either returns a final answer or requests a tool, such as reading a file, querying a database or running a test. The program runs the tool, adds the result to the conversation, and repeats. Claude Code is an agent of this kind for software work, and the [Anthropic guidance on building effective agents](https://www.anthropic.com/engineering/building-effective-agents) describes when to use a fixed workflow instead.

## Why does it exist

Many tasks cannot be written as a fixed sequence in advance: the next step depends on what the last one found. An agent handles that variability. The cost is that the program no longer controls the order of steps, so safety and correctness must come from the loop's guardrails and from checking the results.

## Prerequisites

- Model calls and tool definitions are described in the [tool use documentation](https://docs.anthropic.com/en/docs/build-with-claude/tool-use/overview).
- Retrieval and prompt construction from [Lesson L023](/learn/genai-agents/rag-retrieval-augmented-generation) are used inside many agents.
- Review and test gates from [Lesson L021](/learn/cicd-observability/cicd-testing-and-release-safety) are how agent output is checked.

## How it works internally

**The loop.** Each iteration gives the model the conversation so far. The model returns one of two things: a final answer, or a tool request with a name and arguments. The program validates the request, runs the tool, appends the result, and continues. The loop ends when the model answers, when a limit is reached, or when a required approval is refused.

**Guardrails in the loop.** Four controls belong in the program, not in the prompt:

1. A step limit, so a confused model cannot loop forever.
2. A registry of tools. A request for a name that is not registered is refused, and inherited properties of JavaScript objects (such as `toString`) are not treated as tools.
3. Approval for tools with side effects, shown to a human with the exact arguments before the tool runs.
4. Errors from tools returned as results, so the model can recover, and so the loop keeps control.

**Why prompts are not controls.** An instruction such as "never delete files without asking" is a request the model usually follows. It is not a guarantee. Anything the model reads, including retrieved documents or web pages, can contain text that changes its behaviour. Only checks in code, such as an approval gate or a permission rule, hold regardless of what the model says.

**Permissions in Claude Code.** Claude Code asks before using tools that could change things, and you can allow or deny tools by pattern. The [permissions documentation](https://docs.claude.com/en/docs/claude-code/permissions) describes the rules. In non-interactive mode, `claude -p` runs one prompt and prints the result. The installed CLI (version 2.1.351 in this lab) lists the relevant flags: `--permission-mode`, `--allowedTools`, `--disallowedTools`, `--output-format`, `--model`, `--mcp-config`, `--settings`, `--add-dir`, `--resume` and `--bare`. Use the narrowest set for the task.

**Extensions.** Claude Code supports [hooks](https://docs.claude.com/en/docs/claude-code/hooks) that run commands at points in the session, [subagents](https://docs.claude.com/en/docs/claude-code/sub-agents) with their own instructions and tools, and [Model Context Protocol](https://modelcontextprotocol.io/) servers that expose external tools. Each is an extension point with its own permissions to review.

## Step-by-step execution flow

An agent is asked to fix a failing test in a repository:

1. The model is given the task and the list of allowed tools: read files, search, edit files in the working directory, run the test command.
2. It requests a search for the failing test. The loop runs the search and returns the matches.
3. It reads the test and the code under test, then proposes an edit. The edit tool does not need approval, but the change is written to a branch and shown in the diff.
4. It requests the test command. The result shows a new failure, which is returned to the model as a result.
5. After a bounded number of steps, the model answers with a summary, or the step limit stops the loop.
6. A human reviews the diff and the test output before anything is merged. The check that matters is the test result on the merged code, run by CI.

## Architecture

```mermaid
flowchart LR
  T[Task] --> L[Agent loop: step limit, tool registry]
  L -->|model turn| M[Model]
  M -->|answer| O[Result for human review]
  M -->|tool request| G{Approval needed?}
  G -->|yes| H[Human approves with arguments shown]
  G -->|no| X[Run tool]
  H -->|approved| X
  X -->|result or error| L
  L --> LOG[(Audit log: every call and result)]
```

The approval gate and the audit log sit in the loop, so no path to a tool bypasses them.

## Real-world analogy

A new employee working through a ticket queue with a manager's delegation. They may look things up and draft changes on their own. Before they send a refund or change a customer's account, they need sign-off, and the request must show the exact amount and account. Every action goes into a log the manager can read. Limits on how many tickets one session may handle stop a runaway process.

## Practical example

The loop in `src/lib/agent-loop.ts` has six tests in `tests/agent-loop.test.ts`. They use a scripted model that returns predetermined turns, so the loop's behaviour can be checked without any API call:

| Test | Result |
|---|---|
| A tool result is fed back and the model then answers | Pass |
| A tool needing approval does not run when approval is refused, and the run ends as `denied` | Pass |
| An unregistered tool name is refused and does not run | Pass |
| An inherited property name (`toString`) is not treated as a tool | Pass |
| The loop stops at the step limit when the model keeps calling a tool | Pass |
| A thrown tool error becomes a result, and the run continues | Pass |

No live model was called. The scripted model shows the loop's behaviour; it does not show how a real model chooses its steps.

## Production-level code examples

Wiring the loop to a real model and to an approval step that shows the arguments. The model call is a sketch: it depends on the SDK version you install, so check the [tool use documentation](https://docs.anthropic.com/en/docs/build-with-claude/tool-use/overview) for the current request shape.

```ts
import { runAgent, type Tool } from '@/lib/agent-loop';

const tools: Record<string, Tool> = {
  search_docs: { run: async (input) => searchDocs(String((input as { q: string }).q)) },
  issue_refund: {
    needsApproval: true,                       // money moves: a human must approve each call
    run: async (input) => refund(input as { orderId: string; cents: number }),
  },
};

const outcome = await runAgent({
  task: 'Check whether order 42 qualifies for a refund and explain why.',
  model: callModel,                            // wraps your SDK call and maps its tool-use blocks to ModelTurn
  tools,
  approve: async (name, input) => {
    await auditLog({ name, input, at: new Date().toISOString() });
    return askHuman(`Allow ${name} with ${JSON.stringify(input)}?`); // the human sees the exact arguments
  },
  maxSteps: 6,
});
```

Every tool call is logged before it runs, including the ones that are refused.

## Trade-offs

- **Agent versus workflow.** An agent handles unknown steps but is harder to test, to predict and to secure. A workflow is predictable; use it when the steps are known.
- **Autonomy versus approvals.** More approvals mean safer and slower work. Approve by category of effect rather than every call, and show the arguments.
- **Broad versus narrow tools.** A single general shell tool is flexible and hard to restrict. Several narrow tools are easier to permission and to audit.
- **Step limit.** A low limit stops runaway loops but cuts off legitimate long tasks. Set it from measured task lengths.

## Performance implications

- Each step is a model call. Cost and latency grow with steps and with the size of the conversation.
- Long conversations raise cost on every turn; summarise or drop old tool output that is no longer needed.
- Parallel tool calls, where the model requests several independent tools at once, reduce wall-clock time.
- A tool that returns very large output bloats the context. Return the relevant part.

## Security considerations

- Treat tool results and retrieved content as untrusted. Text in a web page or file can try to direct the agent (see [Lesson L023](/learn/genai-agents/rag-retrieval-augmented-generation)).
- Give each agent the least permission it needs, and separate read tools from write tools.
- Keep credentials out of the prompt. Tools should hold the credentials and check permissions themselves.
- Approval must show the exact arguments. Approving "a refund" without the amount is not approval.
- Log every call and result. A log is how you find out what an agent did.

## Scalability considerations

- Run agents with timeouts and budgets per task, so one task cannot consume unbounded resources.
- Queue tasks rather than running many agents at once against the same resource.
- Keep tool endpoints rate limited (see [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting)); an agent can call a tool far faster than a person.
- Share evaluation sets across teams so that changes to agents are compared on the same tasks.

## Common mistakes

- **Relying on the prompt for safety.** Use code-level gates.
- **No step limit.** A confused loop runs up cost and changes.
- **Approving without reading.** Approval fatigue turns the gate into a formality.
- **Letting the agent edit its own tests.** Passing tests then say nothing.
- **No audit log.** Problems cannot be traced.
- **Giving broad credentials.** The blast radius of a mistake is the whole account.

## Edge cases and failure scenarios

- **Tool succeeds but the model misreads the result.** The loop cannot know. Check the final output against the source for anything important.
- **Approval times out.** Treat a timeout as a refusal, not as approval.
- **The model requests a tool with malformed arguments.** Validate against the tool's schema before running it, and return the error as a result.
- **Two agents change the same file.** Coordinate through branches and review, or serialise the work.
- **Context grows beyond the limit.** Summarise or truncate old results; decide what to keep before it is lost.

## Debugging and troubleshooting

1. **Read the transcript.** The sequence of model turns and tool results shows where the agent went wrong.
2. **Check the arguments of each tool call.** Most bad actions start from a wrong argument.
3. **Reproduce with a scripted model.** Record the turns that caused the problem and replay them in a test.
4. **Look for repeated calls.** The same call several times in a row points at a missing result or an unclear error message.
5. **Check the step limit hits.** A run that always reaches the limit usually has a task the tools cannot finish.

## Best practices

- Start with a workflow; use an agent where the steps genuinely vary.
- Put step limits, tool registries, approval gates and logging in the loop.
- Return tool errors to the model as results, with clear messages.
- Give each agent narrow tools and the least credentials.
- Approve by effect, and show the exact arguments.
- Evaluate on a fixed task set with checkable outcomes, and read the diffs.
- Run Claude Code non-interactively only with an explicit permission set.

## Frequently asked questions

**When should I build an agent instead of a workflow?** When the next step depends on results that cannot be predicted in advance, and the cost of a wrong step is bounded by the tools and approvals.

**Is Claude Code a good tool for this?** It is an agent for software work, with its own permission system, hooks, subagents and MCP support. Use its documented controls rather than reimplementing them, and review what it is permitted to do.

**How do I stop an agent from running a destructive command?** Deny the command in the permission settings, prefer narrow tools, and require approval for anything irreversible. Do not rely on the prompt alone.

**What does "forward deployed engineering" mean for this work?** The term describes engineers who work with customers to deploy systems in their environment. For agents, it means evaluating them on real tasks and building the controls each customer needs.

## Interview questions

**Q: How do you decide which actions an agent may take without asking?**
Classify tools by effect. Reversible, non-sensitive actions can be automatic with logs. Money, messages, deletions and permission changes need approval, enforced in code, with the arguments shown.

**Q: How do you evaluate a code-writing agent?**
A fixed task set with checkable outcomes, repeated runs, a review of the diff for edits to tests, and metrics on success, steps, cost and later defects.

**Q: Agent or workflow?**
A workflow when the steps are known; an agent when they are not. Either way, bound the steps and the tools.

## Practical assignment

1. Run `npx vitest run tests/agent-loop.test.ts`. Add a test that an approval refusal stops the loop before the next tool call.
2. Wrap a real tool of your choice (for example a read-only search over a folder) and write a scripted transcript that calls it twice, then answers.
3. Run `claude --help` and list the flags that restrict tools. Pick one task and write the exact command you would use to run Claude Code non-interactively with only the tools that task needs. Do not run it on a repository you care about until you have read the permission rules.
4. Write an evaluation of five tasks for an agent of your choice, each with a checkable outcome, and run it three times. Record how many runs succeed each time.

## Revision notes

- An agent is a loop: model turn, tool call, result, repeat, until an answer or a limit.
- Guardrails belong in code: step limit, tool registry, approval gate, audit log.
- Return tool errors as results; do not crash the loop.
- Prompts are not security controls.
- Claude Code: use `-p` for non-interactive runs, and `--allowedTools` and `--disallowedTools` to restrict tools.
- Evaluate on fixed tasks, and read the diffs, not only the test results.
- Use a workflow when the steps are known.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
