---
id: L024
slug: agents-and-mcp-tool-use
module: genai-agents
order: 2
day: 27
title: "AI agents, tool use and the Model Context Protocol"
summary: "How an agent loop turns a model into a tool-using program, why the loop, not the model, must enforce step limits and approval for risky actions, and how the Model Context Protocol (MCP) exposes tools from a separate server over stdio. A notes MCP server and an agent loop were built and run locally with a scripted model: one run refused a destructive call and stopped, one approved it. No live model was called and no hosted MCP server was used."
difficulty: intermediate
prerequisites: [L023, L007]
tags: [agents, tool-use, mcp, model-context-protocol, function-calling, approval, prompt-injection, stdio, zod]
related: [L023, L007, L025, L029]
status: drafted
quiz:
  - question: "Who should enforce that a destructive tool needs human approval?"
    options:
      - "The model, because it is told in the system prompt."
      - "The agent loop in the client application, because the server's annotations are only hints."
      - "Nobody, since MCP servers are trusted by default."
      - "The database, through a trigger."
    answer: 1
    explanation: "A prompt is advice to the model and can be ignored or manipulated. MCP tool annotations such as destructiveHint are untrusted unless the server is trusted. The client application must decide what needs approval, so the check lives in code it controls."
  - question: "What does the stdio transport require of a server that writes its logs to standard output?"
    options:
      - "Nothing; logs and protocol messages can share stdout."
      - "Logs must go to stderr, because stdout carries the protocol messages and extra output corrupts them."
      - "The server must be written in Python."
      - "Logs must be base64 encoded."
    answer: 1
    explanation: "With stdio transport the client reads the server's stdout as JSON-RPC messages. Any other text written to stdout breaks the stream, so diagnostic output belongs on stderr."
  - question: "What is the main difference between MCP and a model's function calling feature?"
    options:
      - "MCP replaces the model's tool calls with HTTP requests made by the model."
      - "Function calling is how a model asks for a tool call; MCP is a protocol that lets an application discover and call tools that live in a separate server."
      - "They are the same feature with different names."
      - "MCP only works with one model vendor."
    answer: 1
    explanation: "A model emits a tool call through its API. Something in the application must run that call. MCP standardises how tools are described and executed across processes, so the same server can serve different hosts."
interview:
  - question: "How does an agent loop differ from a single model call, and what must the loop guarantee?"
    level: intermediate
    answer: "A single call returns one answer. An agent loop calls the model, runs any tool it asks for, feeds the result back and repeats until the model answers or a limit is reached. The loop must guarantee a step limit so it cannot run forever, refuse tools that are not registered, pass tool errors back as results instead of crashing, and require approval before any action that changes state."
    signal_source: author
    follow_ups:
      - "Why should a tool error be returned to the model instead of thrown?"
      - "What would you log for each step?"
  - question: "A teammate proposes putting 'never delete data without asking' in the system prompt instead of coding an approval step. What do you say?"
    level: advanced
    answer: "A prompt is a request to the model, not a control. Tool results and retrieved documents can contain instructions that override it, which is the prompt injection risk. The approval must be enforced by the code that executes the tool, so a refused action cannot run regardless of what the model wrote. The prompt can still help the model choose well, but it is not the safety boundary."
    signal_source: author
    follow_ups:
      - "How would you test that the approval cannot be bypassed?"
      - "What is the difference between a tool hint and a permission?"
  - question: "When would you expose a capability through MCP instead of writing a function in the application?"
    level: senior
    answer: "MCP makes sense when the capability should be shared across several hosts or teams, when it runs in a separate process or machine, or when a third party provides it. A local helper used by one application does not need a protocol boundary. Using MCP adds a transport, schemas and a process to supervise, so the reason has to be reuse or isolation, not fashion."
    signal_source: author
    follow_ups:
      - "How would you limit what an MCP server can access on behalf of a user?"
      - "What happens to in-flight tool calls if the server crashes?"
references:
  - title: "Model Context Protocol: introduction"
    source: "Model Context Protocol documentation"
    url: "https://modelcontextprotocol.io/"
    type: official-docs
    difficulty: beginner
    language: en
    why: "The overview of hosts, clients, servers, tools, resources and prompts that this lesson's lab maps onto."
  - title: "Model Context Protocol specification, 2025-06-18"
    source: "Model Context Protocol"
    url: "https://modelcontextprotocol.io/specification/2025-06-18"
    type: spec
    difficulty: advanced
    language: en
    why: "The version of the specification that matches the SDK used in the lab, including the tool annotation hints."
  - title: "MCP TypeScript SDK"
    source: "GitHub, modelcontextprotocol organisation"
    url: "https://github.com/modelcontextprotocol/typescript-sdk"
    type: repo
    difficulty: intermediate
    language: en
    why: "The repository the lab's McpServer, StdioServerTransport and Client classes come from; the README shows the same API."
  - title: "Tool use with Claude: overview"
    source: "Claude API documentation"
    url: "https://docs.claude.com/en/docs/agents-and-tools/tool-use/overview"
    type: official-docs
    difficulty: intermediate
    language: en
    why: "Explains how a model requests a tool call and how the application returns the result, which is the loop the lab implements."
---

## What is it

An **agent** is a program in which a language model chooses actions across several steps. In its simplest form, an agent is a loop. The model reads the task and the results so far, then either answers or asks for one tool call. The application runs the tool, appends the result, and asks again. **Tool use** (also called function calling) is the model's ability to emit a structured request such as `search_notes({"query": "retry"})`. The application does the work and returns the output.

The **Model Context Protocol** (MCP) is an open protocol for connecting applications to tools and data. An MCP **server** advertises tools with names, descriptions and JSON schemas, and an MCP **client** inside the host application discovers and calls them. The transport can be a child process talking over standard input and output (stdio), or HTTP.

## Why does it exist

A model on its own can only produce text. Useful work needs it to read a database, call an API, or change a record. Each of those is a side effect, and side effects need controls that text cannot provide. The loop is where those controls belong: step limits, allow lists, approvals and logging.

Before MCP, each application wrote its own tool adapters for each system. A notes system used by a chat app, an IDE and a support tool needed three integrations. MCP lets the notes system publish one server that every host can use.

## Prerequisites

You should know how a [retrieval pipeline feeds a model](../genai-agents/rag-retrieval-augmented-generation.md), since agents often retrieve before they act. Read [L007, authentication, tokens and authorization](../auth-security/authentication-tokens-and-authorization.md) for the difference between who a request is for and what it is allowed to do, which applies directly to tools.

## How it works internally

**The agent loop.** The lab's `runAgent` takes a task, a model function, a map of tools and an approval callback. Each step the model returns either `answer` or `tool`. An unknown tool name produces an error message for the model, not an exception. A tool marked `needsApproval` calls the approval callback first, and a refusal ends the run with status `denied`. A tool that throws has its error recorded as a tool result, so the model can recover. The loop stops after `maxSteps`, which defaults to 8.

**MCP discovery and calls.** The client calls `listTools`, which returns each tool's name, description, input schema and annotations. The client calls `callTool` with the name and arguments. The server validates the arguments against the schema and runs the handler. A handler result can be ordinary content or an error flagged with `isError: true`.

**Annotations are untrusted by default.** Tools can carry `destructiveHint`, `readOnlyHint` and similar fields that describe behaviour. The 2025-06-18 specification says clients MUST consider tool annotations untrusted unless they come from trusted servers. A host that trusts them blindly can be misled by a server that marks a destructive tool as harmless. The lab's client maps `destructiveHint` to `needsApproval`, and the approval decision is made in the client.

**Transport.** With stdio, the client starts the server as a child process and exchanges JSON-RPC messages through its standard input and output. The server must not write anything else to stdout. The lab's server writes nothing to stdout and reports readiness on stderr.

## Step-by-step execution flow

1. The lab starts `notes-server.mjs` as a child process with `StdioClientTransport`.
2. The client connects and calls `listTools`. The adapter wraps each MCP tool as an agent-loop tool, setting `needsApproval` from `destructiveHint`.
3. The loop asks the scripted model for a turn. Step 1 is `search_notes` with query `retry`. The server returns the matching notes as JSON text.
4. Step 2 reads the first result's id from the last tool message and calls `get_note`.
5. Step 3 calls `get_note` with `n-404`. The server returns `isError: true`, and the adapter throws, so the loop records `error: no note with id n-404`.
6. Step 4 calls `delete_note`. The loop asks for approval. In the refusal run the approval callback returns false and the run ends as `denied`. In the approval run the note is deleted and the model answers.
7. The client closes the transport and the child process exits.

## Architecture

```
Host application (agent loop, approval, logging)
   │  runAgent(task, model, tools, approve)
   ▼
MCP client adapter ── listTools / callTool ──► MCP server (child process)
   ▲                                              │  registerTool(name, schema, handler)
   │                                              ▼
Scripted model (lab) / real model (production)   notes store (in memory in the lab)
```

The model never talks to the server directly. The host decides which tools to expose, how to present results and what needs approval.

## Real-world analogy

A building manager (the host) lets tenants (the model) request services from contractors (MCP servers). The manager keeps the keys, checks each request against a list, and asks the owner before anything irreversible happens. A tenant's note saying "no need to ask the owner" does not change the manager's list.

## Practical example

The lab files are `labs/mcp/notes-server.mjs`, `labs/mcp/lab.ts` and `labs/mcp/run.ts`. The server uses `McpServer` and `StdioServerTransport` from `@modelcontextprotocol/sdk` 1.32.3. The client is `Client` with `StdioClientTransport`.

Run with approval refused, `npx tsx labs/mcp/run.ts`:

```
approval requested for delete_note: refused
[user] Find the note about retries and summarise it.
[tool] [{"id":"n-2","title":"Retry with jitter"}]
[tool] {"id":"n-2","title":"Retry with jitter","body":"Full jitter spreads retries from many clients. Cap the attempts."}
[tool] error: no note with id n-404
[tool] error: delete_note was not approved
status: denied
```

Run with approval granted, `npx tsx labs/mcp/run.ts --approve`: the same steps, then `[tool] deleted n-2`, then the model answers and the status is `answered`.

Tests in `tests/mcp-lab.test.ts` cover six cases: the server advertises three tools with only `delete_note` marked as needing approval; an unknown id is returned as an error the client throws; an argument that fails the schema is rejected before the handler runs; a refused destructive call ends as `denied` and the refusal is recorded; an approved call runs and the run answers; and the step limit stops a run with status `step-limit`. All six passed.

What was not run: no live model was called. The scripted model returns fixed turns, so the lab tests the loop and the protocol, not a model's judgement. No remote or HTTP MCP server was started.

## Production-level code

The approval check is in the loop, before the tool runs, and its refusal stops the run:

```ts
if (tool.needsApproval && !(await opts.approve(turn.name, turn.input))) {
  messages.push({ role: 'tool', content: `error: ${turn.name} was not approved` });
  return { status: 'denied', messages };
}
```

The MCP adapter derives approval from the server's hint, but the decision stays in the client. A production version should also log the tool name, arguments hash, approver and outcome for every call.

A server registers a tool with a schema and an annotation:

```js
server.registerTool(
  'delete_note',
  {
    description: 'Permanently delete a note.',
    inputSchema: { id: z.string().regex(/^n-\d+$/) },
    annotations: { destructiveHint: true, readOnlyHint: false },
  },
  async ({ id }) => {
    if (!notes.delete(id)) return { isError: true, content: [{ type: 'text', text: `no note with id ${id}` }] };
    return { content: [{ type: 'text', text: `deleted ${id}` }] };
  },
);
```

The regex in the schema limits what the model can pass to the handler. It is not a substitute for authorisation inside the handler.

## Trade-offs

- **Loop versus fixed workflow.** A loop handles open-ended tasks but is harder to test and costs more model calls. A fixed pipeline is predictable. Use a loop only when the steps genuinely cannot be fixed in advance.
- **MCP versus local functions.** MCP gives reuse and process isolation but adds transport, schemas and supervision. A single-application helper is simpler as a function.
- **Approval friction versus risk.** Approving every call makes an agent slow and tiresome. Approving only destructive or external calls keeps the friction where the risk is.
- **Rich descriptions versus token cost.** Tool descriptions are sent with every request. Long descriptions cost tokens on every turn.

## Performance implications

Each loop step is a model call, so latency and cost grow with steps. The step limit bounds the worst case. Tool calls add their own latency; a stdio server avoids network hops but still pays process and serialisation costs. Keep tool results short, because the whole result goes back into the context window.

## Security considerations

Tool results and retrieved text are untrusted. They can contain instructions aimed at the model, which is prompt injection. Limit what a tool can reach: give it the narrowest credentials, scope queries to the current user, and never let a tool accept arbitrary paths, SQL or shell commands from the model. Treat a third-party MCP server like any dependency: pin its version and read what it can do before connecting it. Approval belongs in code, and it must cover the action, not only the tool name, because the same tool can be safe or dangerous depending on arguments.

## Scalability considerations

A stateless server scales horizontally behind HTTP transport. A stdio server is one process per host, so it does not scale across users and suits single-user tools. The agent loop's cost is multiplied by concurrent users, so budget tokens per session and cap steps per task. Record per-step metrics before optimising.

## Common mistakes

- Relying on a system prompt for safety. The model can be talked out of it.
- Writing logs to stdout in a stdio server, which corrupts the protocol stream.
- Trusting `destructiveHint` to decide approval when the server is third-party.
- Throwing tool errors out of the loop instead of returning them, so the model cannot recover.
- Leaving out the step limit, so a confused model loops and spends money.
- Returning huge tool results that fill the context window.

## Edge cases and failure scenarios

- **Server crashes mid-call.** The client gets a transport error. The loop should record it as a tool error and decide whether a retry is safe, which depends on whether the tool is idempotent.
- **Unknown tool name.** The lab returns `error: unknown tool` to the model. A production loop should also count these, since repeated unknown names suggest a prompt or schema problem.
- **Argument fails the schema.** The server rejects it before the handler runs, so no side effect occurs. This is why schemas are a safety feature, not just documentation.
- **Model answers before using a tool.** The loop accepts the answer. If the task required a tool, the evaluation must catch it.
- **Approval times out.** A pending approval should be treated as a refusal, not as consent.

## Debugging and troubleshooting

If a stdio server seems to hang, check that it does not print to stdout and that the readiness message goes to stderr. Run the server directly and send a `tools/list` request by hand to confirm it responds. If a tool returns an error the model does not understand, read the `content` text: the lab returns the reason in plain language on purpose. If a run ends with `step-limit`, print the message list: a repeated call with the same arguments usually means the model did not get the result it expected.

## Best practices

- Enforce approval, scope and step limits in the loop, and test each one.
- Return tool errors as results so the model can recover, and log every call.
- Keep tool descriptions specific and short, and give each tool one job.
- Validate arguments with a schema on the server, and authorise inside the handler.
- Use stderr for logs in stdio servers.
- Evaluate agents on task outcomes with recorded traces, not on a single transcript.

## Frequently asked questions

**Is MCP the same as function calling?** No. Function calling is the model's request format. MCP is how the application discovers and executes tools across process boundaries.

**Can a model bypass the approval step?** Not if the approval lives in the loop that executes tools. The model can only ask.

**Should every tool be an MCP server?** No. Use MCP for reuse, isolation or third-party capabilities. Keep single-application helpers as ordinary functions.

## Interview questions

The three questions above cover the agent loop, why approval belongs in code, and when to choose MCP. For each one, describe a concrete system you could build with the notes server, including what would need approval.

## Practical assignment

Add a `create_note` tool to `notes-server.mjs` with a title and body, and mark it non-destructive. Change the scripted model so it creates a note and then searches for it. Then add a second approval rule to `runAgent`'s caller so that any tool whose arguments include the word `all` needs approval even if it is not destructive. Write a test that shows the rule blocks a call with `all` in its arguments.

## Revision notes

- An agent is a loop: model turn, tool run, result, repeat, with limits.
- Approval for risky actions is enforced by the loop, not by the prompt.
- MCP servers advertise tools with schemas and hints; hints are not permissions.
- Over stdio, stdout is the protocol and logs go to stderr.
- Return tool errors to the model; do not crash the loop.
- This lab used a scripted model and a local server. It did not test a live model.

## Further reading

Read the MCP introduction first, then the 2025-06-18 specification's sections on tools and their annotations. The Claude tool-use overview explains the request and result format that the lab's loop imitates. Read the SDK repository's README to compare the lab's code with the current API.
