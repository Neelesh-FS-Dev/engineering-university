import { describe, expect, it } from 'vitest';
import { connectNotes, runLab, toolsFrom } from '../labs/mcp/lab';

describe('notes MCP server over stdio', () => {
  it('advertises three tools and marks only delete_note as destructive', async () => {
    const { client, close } = await connectNotes();
    try {
      const tools = await toolsFrom(client);
      expect(Object.keys(tools).sort()).toEqual(['delete_note', 'get_note', 'search_notes']);
      expect(tools.delete_note!.needsApproval).toBe(true);
      expect(tools.search_notes!.needsApproval).toBe(false);
    } finally {
      await close();
    }
  }, 20000);

  it('returns a tool error (isError) for an unknown id, and the client turns it into a thrown error', async () => {
    const { client, close } = await connectNotes();
    try {
      const tools = await toolsFrom(client);
      await expect(tools.get_note!.run({ id: 'n-404' })).rejects.toThrow('no note with id n-404');
    } finally {
      await close();
    }
  }, 20000);

  it('rejects arguments that fail the server schema before the tool runs', async () => {
    const { client, close } = await connectNotes();
    try {
      const tools = await toolsFrom(client);
      await expect(tools.get_note!.run({ id: 'not-an-id' })).rejects.toThrow();
    } finally {
      await close();
    }
  }, 20000);
});

describe('agent loop calling MCP tools', () => {
  it('stops with denied when the destructive call is not approved, and feeds the refusal back', async () => {
    const outcome = await runLab({ approve: false });
    expect(outcome.status).toBe('denied');
    expect(outcome.messages.map((m) => m.content)).toContain('error: delete_note was not approved');
    expect(outcome.messages.map((m) => m.content)).toContain('error: no note with id n-404');
  }, 30000);

  it('runs the destructive call once approved and then answers', async () => {
    const outcome = await runLab({ approve: true });
    expect(outcome.status).toBe('answered');
    expect(outcome.messages.map((m) => m.content)).toContain('deleted n-2');
    expect(outcome.answer).toBe('Found the retry note and reported the rest.');
  }, 30000);

  it('stops at the step limit instead of looping forever', async () => {
    const outcome = await runLab({ approve: true, maxSteps: 2 });
    expect(outcome.status).toBe('step-limit');
  }, 30000);
});
