// A small MCP server over stdio. stdout carries the protocol, so every log line goes to stderr.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const notes = new Map([
  ['n-1', { id: 'n-1', title: 'Idempotency keys', body: 'Send the same key on retries so a charge runs once.' }],
  ['n-2', { id: 'n-2', title: 'Retry with jitter', body: 'Full jitter spreads retries from many clients. Cap the attempts.' }],
  ['n-3', { id: 'n-3', title: 'Circuit breaker', body: 'Open after repeated failures, fail fast, then half-open to probe.' }],
]);

const server = new McpServer({ name: 'notes', version: '1.0.0' });

server.registerTool(
  'search_notes',
  {
    description: 'Find notes whose title or body contains the query (case-insensitive).',
    inputSchema: { query: z.string().min(1).max(200) },
    annotations: { readOnlyHint: true },
  },
  async ({ query }) => {
    const q = query.toLowerCase();
    const hits = [...notes.values()]
      .filter((n) => `${n.title} ${n.body}`.toLowerCase().includes(q))
      .map(({ id, title }) => ({ id, title }));
    return { content: [{ type: 'text', text: JSON.stringify(hits) }] };
  },
);

server.registerTool(
  'get_note',
  {
    description: 'Return one note by id.',
    inputSchema: { id: z.string().regex(/^n-\d+$/) },
    annotations: { readOnlyHint: true },
  },
  async ({ id }) => {
    const note = notes.get(id);
    if (!note) return { isError: true, content: [{ type: 'text', text: `no note with id ${id}` }] };
    return { content: [{ type: 'text', text: JSON.stringify(note) }] };
  },
);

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

await server.connect(new StdioServerTransport());
console.error('notes server ready');
