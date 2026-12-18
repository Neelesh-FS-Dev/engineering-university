import { describe, expect, it } from 'vitest';
import { runAgent, type ModelTurn } from '@/lib/agent-loop';

/** A scripted model: returns the next scripted turn, ignoring the conversation. */
function script(turns: ModelTurn[]) {
  let i = 0;
  return async () => turns[Math.min(i++, turns.length - 1)]!;
}

const approveAll = async () => true;
const approveNone = async () => false;

describe('runAgent', () => {
  it('runs a tool, feeds its result back, then answers', async () => {
    const out = await runAgent({
      task: 'order status for 42?',
      model: script([{ type: 'tool', name: 'lookup', input: { id: 42 } }, { type: 'answer', text: 'shipped' }]),
      tools: { lookup: { run: async () => '{"status":"shipped"}' } },
      approve: approveAll,
    });
    expect(out.status).toBe('answered');
    expect(out.answer).toBe('shipped');
    expect(out.messages.some((m) => m.role === 'tool' && m.content.includes('shipped'))).toBe(true);
  });

  it('never runs a tool that needs approval when approval is refused', async () => {
    let ran = false;
    const out = await runAgent({
      task: 'refund order 42',
      model: script([{ type: 'tool', name: 'refund', input: { id: 42 } }]),
      tools: { refund: { needsApproval: true, run: async () => { ran = true; return 'ok'; } } },
      approve: approveNone,
    });
    expect(ran).toBe(false);
    expect(out.status).toBe('denied');
  });

  it('refuses a tool name that is not registered', async () => {
    let calls = 0;
    const out = await runAgent({
      task: 'do something',
      model: script([{ type: 'tool', name: 'delete_everything', input: {} }, { type: 'answer', text: 'done' }]),
      tools: { lookup: { run: async () => { calls++; return 'x'; } } },
      approve: approveAll,
    });
    expect(calls).toBe(0);
    expect(out.messages[1]!.content).toBe('error: unknown tool delete_everything');
    expect(out.status).toBe('answered');
  });

  it('does not treat inherited object properties as tools', async () => {
    const out = await runAgent({
      task: 'x',
      model: script([{ type: 'tool', name: 'toString', input: {} }, { type: 'answer', text: 'ok' }]),
      tools: {},
      approve: approveAll,
    });
    expect(out.messages[1]!.content).toBe('error: unknown tool toString');
  });

  it('stops at the step limit when the model keeps calling tools', async () => {
    const out = await runAgent({
      task: 'loop forever',
      model: script([{ type: 'tool', name: 'ping', input: {} }]),
      tools: { ping: { run: async () => 'pong' } },
      approve: approveAll,
      maxSteps: 3,
    });
    expect(out.status).toBe('step-limit');
  });

  it('turns a thrown tool error into a result and keeps going', async () => {
    const out = await runAgent({
      task: 'x',
      model: script([{ type: 'tool', name: 'flaky', input: {} }, { type: 'answer', text: 'recovered' }]),
      tools: { flaky: { run: async () => { throw new Error('db timeout'); } } },
      approve: approveAll,
    });
    expect(out.messages[1]!.content).toBe('error: db timeout');
    expect(out.status).toBe('answered');
  });
});
