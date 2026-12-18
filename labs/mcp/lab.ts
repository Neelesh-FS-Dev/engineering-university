import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { runAgent, type Message, type ModelTurn, type Outcome, type Tool } from '../../src/lib/agent-loop';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Starts the notes server as a child process and returns a connected MCP client. */
export async function connectNotes() {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(here, 'notes-server.mjs')],
    stderr: 'ignore',
  });
  const client = new Client({ name: 'lab-client', version: '1.0.0' });
  await client.connect(transport);
  return { client, close: () => client.close() };
}

/**
 * Wraps every MCP tool as an agent-loop Tool. The server's destructiveHint is a hint, not a guarantee,
 * so the client decides what needs approval: here, any tool the server marks destructive.
 */
export async function toolsFrom(client: Client): Promise<Record<string, Tool>> {
  const { tools } = await client.listTools();
  const out: Record<string, Tool> = {};
  for (const t of tools) {
    out[t.name] = {
      needsApproval: t.annotations?.destructiveHint === true,
      run: async (input) => {
        const res = await client.callTool({ name: t.name, arguments: (input ?? {}) as Record<string, unknown> });
        const text = (res.content as { type: string; text?: string }[])
          .map((c) => (c.type === 'text' ? c.text ?? '' : ''))
          .join('\n');
        if (res.isError) throw new Error(text);
        return text;
      },
    };
  }
  return out;
}

/** A scripted model: it reads the last tool result, so the answer depends on what the server returned. */
export function scriptedModel(): (messages: Message[]) => Promise<ModelTurn> {
  let step = 0;
  return async (messages) => {
    const lastTool = [...messages].reverse().find((m) => m.role === 'tool')?.content ?? '';
    step++;
    if (step === 1) return { type: 'tool', name: 'search_notes', input: { query: 'retry' } };
    if (step === 2) {
      const first = JSON.parse(lastTool) as { id: string }[];
      return { type: 'tool', name: 'get_note', input: { id: first[1]?.id ?? 'n-2' } };
    }
    if (step === 3) return { type: 'tool', name: 'get_note', input: { id: 'n-404' } }; // server error, fed back
    if (step === 4) return { type: 'tool', name: 'delete_note', input: { id: 'n-2' } }; // needs approval
    return { type: 'answer', text: 'Found the retry note and reported the rest.' };
  };
}

export async function runLab(opts: { approve: boolean; maxSteps?: number; model?: (m: Message[]) => Promise<ModelTurn> }): Promise<Outcome> {
  const { client, close } = await connectNotes();
  try {
    const tools = await toolsFrom(client);
    return await runAgent({
      task: 'Find the note about retries and summarise it.',
      model: opts.model ?? scriptedModel(),
      tools,
      approve: async (name) => {
        console.log(`approval requested for ${name}: ${opts.approve ? 'granted' : 'refused'}`);
        return opts.approve;
      },
      maxSteps: opts.maxSteps,
    });
  } finally {
    await close();
  }
}
