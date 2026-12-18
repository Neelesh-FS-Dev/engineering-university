/**
 * A tool-using agent loop with explicit guardrails. The model is any function that returns either a
 * final answer or one tool call. The loop is the part that must be correct: it enforces the step limit,
 * refuses unknown tools, asks for approval before risky tools, and feeds tool errors back as results
 * instead of crashing.
 */
export type ModelTurn = { type: 'answer'; text: string } | { type: 'tool'; name: string; input: unknown };
export type Tool = { run: (input: unknown) => Promise<string>; needsApproval?: boolean };
export type Message = { role: 'user' | 'assistant' | 'tool'; content: string };
export type Outcome = { status: 'answered' | 'step-limit' | 'denied'; answer?: string; messages: Message[] };

export async function runAgent(opts: {
  task: string;
  model: (messages: Message[]) => Promise<ModelTurn>;
  tools: Record<string, Tool>;
  approve: (name: string, input: unknown) => Promise<boolean>;
  maxSteps?: number;
}): Promise<Outcome> {
  const maxSteps = opts.maxSteps ?? 8;
  const messages: Message[] = [{ role: 'user', content: opts.task }];

  for (let step = 0; step < maxSteps; step++) {
    const turn = await opts.model(messages);
    if (turn.type === 'answer') {
      messages.push({ role: 'assistant', content: turn.text });
      return { status: 'answered', answer: turn.text, messages };
    }

    const tool = Object.prototype.hasOwnProperty.call(opts.tools, turn.name) ? opts.tools[turn.name] : undefined;
    if (!tool) {
      messages.push({ role: 'tool', content: `error: unknown tool ${turn.name}` });
      continue;
    }
    if (tool.needsApproval && !(await opts.approve(turn.name, turn.input))) {
      messages.push({ role: 'tool', content: `error: ${turn.name} was not approved` });
      return { status: 'denied', messages };
    }
    try {
      const result = await tool.run(turn.input);
      messages.push({ role: 'tool', content: result });
    } catch (err) {
      messages.push({ role: 'tool', content: `error: ${err instanceof Error ? err.message : String(err)}` });
    }
  }
  return { status: 'step-limit', messages };
}
