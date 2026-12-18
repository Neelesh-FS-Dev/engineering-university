import { describe, expect, it } from 'vitest';
import { ApiProblem, toResponse } from '@/lib/problem';

describe('toResponse', () => {
  it('returns a Problem Details body for a known error', async () => {
    const res = toResponse(new ApiProblem(404, 'https://api.example.com/problems/not-found', 'Not found', 'No order 42.'), 'req-1');
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toBe('application/problem+json');
    expect(await res.json()).toEqual({
      type: 'https://api.example.com/problems/not-found',
      title: 'Not found',
      status: 404,
      detail: 'No order 42.',
      requestId: 'req-1',
    });
  });

  it('hides internal error details and logs them with the request id', async () => {
    const logged: unknown[] = [];
    const res = toResponse(new Error('connect ECONNREFUSED 10.0.0.5:5432 users table'), 'req-2', (e) => logged.push(e));
    const body = await res.json();
    expect(res.status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('10.0.0.5');
    expect(body.requestId).toBe('req-2');
    expect(logged).toHaveLength(1);
  });
});
