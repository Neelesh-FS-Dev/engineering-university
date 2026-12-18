import { describe, expect, it, vi } from 'vitest';
import {
  buildTutorRequest,
  clientKey,
  createDailyQuota,
  createTutorApi,
  answerLessonQuestion,
  readLimit,
  TUTOR_MAX_OUTPUT_TOKENS,
  TUTOR_MODEL,
  type TutorCaller,
} from '@/lib/tutor';
import { tutorMessage } from '@/components/TutorPanel';

const lesson = { id: 'L001', title: 'Test "lesson"', body: '## What is it\n\nDNS maps names to addresses.' };
const fakeLesson = { ...lesson, slug: 'x', module: 'x', order: 1, summary: 'summary text here', difficulty: 'beginner', prerequisites: [], tags: [], related: [], status: 'drafted', quiz: [], interview: [], references: [], moduleTitle: 'M', moduleOrder: 1, readingMinutes: 1, wordCount: 1, file: 'x.md' } as never;

const ok: TutorCaller = vi.fn(async () => ({ texts: ['DNS maps names.', 'It is cached.'], stopReason: 'end_turn' }));

function ask(api: ReturnType<typeof createTutorApi>, body: unknown, headers: Record<string, string> = {}) {
  return api.ask(new Request('http://test/api/tutor', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }));
}

describe('buildTutorRequest', () => {
  it('uses the default model, caps output and turns adaptive thinking on', () => {
    const req = buildTutorRequest({ lesson, question: '  what is DNS?  ' });
    expect(req.model).toBe(TUTOR_MODEL);
    expect(req.model).toBe('claude-opus-5-5');
    expect(req.max_tokens).toBe(TUTOR_MAX_OUTPUT_TOKENS);
    expect(req.thinking).toEqual({ type: 'adaptive' });
    expect(req).not.toHaveProperty('temperature');
  });

  it('puts the lesson in a cached system block and only the question in the user turn', () => {
    const req = buildTutorRequest({ lesson, question: 'what is DNS?' });
    const blocks = req.system as Array<{ text: string; cache_control?: unknown }>;
    expect(blocks[1]?.cache_control).toEqual({ type: 'ephemeral' });
    expect(blocks[1]?.text).toContain('DNS maps names to addresses.');
    expect(blocks[1]?.text).toContain('<lesson title="Test lesson">');
    expect(JSON.stringify(req.messages)).not.toContain('DNS maps names to addresses.');
    expect(req.messages).toEqual([{ role: 'user', content: 'what is DNS?' }]);
  });
});

describe('answerLessonQuestion', () => {
  it('joins the text blocks of an ordinary reply', async () => {
    const answer = await answerLessonQuestion(ok, { lesson, question: 'q' });
    expect(answer).toEqual({ status: 'answered', answer: 'DNS maps names.\nIt is cached.', truncated: false });
  });

  it('marks a reply cut off by the token cap as truncated', async () => {
    const call: TutorCaller = async () => ({ texts: ['partial'], stopReason: 'max_tokens' });
    expect(await answerLessonQuestion(call, { lesson, question: 'q' })).toMatchObject({ status: 'answered', truncated: true });
  });

  it('reports a refusal and an empty reply explicitly', async () => {
    expect(await answerLessonQuestion(async () => ({ texts: [], stopReason: 'refusal' }), { lesson, question: 'q' })).toEqual({ status: 'refused' });
    expect(await answerLessonQuestion(async () => ({ texts: ['  '], stopReason: 'end_turn' }), { lesson, question: 'q' })).toEqual({ status: 'no_text' });
  });
});

describe('createDailyQuota', () => {
  it('allows up to the limit, then refuses until midnight UTC', () => {
    let t = Date.UTC(2026, 11, 18, 23, 0, 0);
    const quota = createDailyQuota(2, () => t);
    expect(quota.consume('a')).toMatchObject({ allowed: true, remaining: 1 });
    expect(quota.consume('a')).toMatchObject({ allowed: true, remaining: 0 });
    expect(quota.consume('a')).toMatchObject({ allowed: false, remaining: 0, resetAt: '2026-12-19T00:00:00.000Z' });
    expect(quota.consume('b').allowed).toBe(true);
    t = Date.UTC(2026, 11, 19, 0, 0, 1);
    expect(quota.consume('a')).toMatchObject({ allowed: true, remaining: 1 });
  });

  it('gives a unit back on release', () => {
    const quota = createDailyQuota(1, () => 0);
    quota.consume('a');
    quota.release('a');
    expect(quota.consume('a').allowed).toBe(true);
  });
});

describe('clientKey and readLimit', () => {
  it('uses the first forwarded address, then the real-ip header, then one shared bucket', () => {
    expect(clientKey(new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7');
    expect(clientKey(new Headers({ 'x-real-ip': '198.51.100.2' }))).toBe('198.51.100.2');
    expect(clientKey(new Headers())).toBe('unknown');
  });

  it('falls back for missing, blank or invalid numbers', () => {
    expect(readLimit(undefined, 20)).toBe(20);
    expect(readLimit('  ', 20)).toBe(20);
    expect(readLimit('abc', 20)).toBe(20);
    expect(readLimit('-1', 20)).toBe(20);
    expect(readLimit('0', 20)).toBe(0);
    expect(readLimit('7', 20)).toBe(7);
  });
});

describe('createTutorApi', () => {
  const findLesson = (id: string) => (id === 'L001' ? fakeLesson : undefined);

  it('reports disabled and never calls the model when there is no key', async () => {
    const call = vi.fn(ok);
    const api = createTutorApi({ env: {}, call, findLesson });
    expect(await (await api.status()).json()).toEqual({ enabled: false });
    const res = await ask(api, { lessonId: 'L001', question: 'what is DNS' });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'tutor_not_configured' });
    expect(call).not.toHaveBeenCalled();
  });

  it('rejects a blank key as not configured', async () => {
    const api = createTutorApi({ env: { ANTHROPIC_API_KEY: '   ' }, findLesson });
    expect(await (await api.status()).json()).toEqual({ enabled: false });
  });

  it('answers a valid question and returns the remaining allowance', async () => {
    const call = vi.fn(ok);
    const api = createTutorApi({ env: { ANTHROPIC_API_KEY: 'test-key', AI_TUTOR_DAILY_LIMIT: '3' }, call, findLesson });
    expect(await (await api.status()).json()).toEqual({ enabled: true });
    const res = await ask(api, { lessonId: 'L001', question: 'what is DNS' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ answer: 'DNS maps names.\nIt is cached.', truncated: false, remaining: 2 });
    const sent = call.mock.calls[0]?.[0];
    expect(sent?.model).toBe('claude-opus-5-5');
    expect(JSON.stringify(sent)).not.toContain('test-key');
  });

  it('rejects malformed JSON, bad ids, short questions and oversized questions with 400', async () => {
    const api = createTutorApi({ env: { ANTHROPIC_API_KEY: 'k' }, call: ok, findLesson });
    expect((await ask(api, '{not json')).status).toBe(400);
    expect((await ask(api, { lessonId: 'lesson-1', question: 'what is DNS' })).status).toBe(400);
    expect((await ask(api, { lessonId: 'L001', question: ' a ' })).status).toBe(400);
    expect((await ask(api, { lessonId: 'L001', question: 'x'.repeat(501) })).status).toBe(400);
  });

  it('returns 404 for a lesson that does not exist, without spending quota', async () => {
    const call = vi.fn(ok);
    const api = createTutorApi({ env: { ANTHROPIC_API_KEY: 'k', AI_TUTOR_DAILY_LIMIT: '1' }, call, findLesson });
    expect((await ask(api, { lessonId: 'L999', question: 'what is DNS' })).status).toBe(404);
    expect((await ask(api, { lessonId: 'L001', question: 'what is DNS' })).status).toBe(200);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('enforces the per-client limit with Retry-After', async () => {
    const api = createTutorApi({ env: { ANTHROPIC_API_KEY: 'k', AI_TUTOR_DAILY_LIMIT: '1' }, call: ok, findLesson, now: () => Date.UTC(2026, 11, 18, 12, 0, 0) });
    const h = { 'x-forwarded-for': '203.0.113.9' };
    expect((await ask(api, { lessonId: 'L001', question: 'what is DNS' }, h)).status).toBe(200);
    const blocked = await ask(api, { lessonId: 'L001', question: 'what is DNS' }, h);
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ error: 'daily_limit' });
    expect(blocked.headers.get('retry-after')).toBe(String(12 * 3600));
    expect((await ask(api, { lessonId: 'L001', question: 'what is DNS' }, { 'x-forwarded-for': '203.0.113.10' })).status).toBe(200);
  });

  it('gives the quota back when the model call fails', async () => {
    const failing: TutorCaller = async () => { throw new Error('network down'); };
    const api = createTutorApi({ env: { ANTHROPIC_API_KEY: 'k', AI_TUTOR_DAILY_LIMIT: '1' }, call: failing, findLesson });
    const res = await ask(api, { lessonId: 'L001', question: 'what is DNS' });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'upstream_failed' });
    const retry = createTutorApi({ env: { ANTHROPIC_API_KEY: 'k', AI_TUTOR_DAILY_LIMIT: '1' }, call: ok, findLesson });
    expect((await ask(retry, { lessonId: 'L001', question: 'what is DNS' })).status).toBe(200);
  });

  it('stops everyone at the shared daily cap', async () => {
    const api = createTutorApi({ env: { ANTHROPIC_API_KEY: 'k', AI_TUTOR_DAILY_LIMIT: '5', AI_TUTOR_DAILY_TOTAL: '1' }, call: ok, findLesson });
    expect((await ask(api, { lessonId: 'L001', question: 'what is DNS' }, { 'x-forwarded-for': '1.1.1.1' })).status).toBe(200);
    const res = await ask(api, { lessonId: 'L001', question: 'what is DNS' }, { 'x-forwarded-for': '2.2.2.2' });
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: 'daily_cap' });
  });

  it('declines a refusal with 422', async () => {
    const api = createTutorApi({ env: { ANTHROPIC_API_KEY: 'k' }, call: async () => ({ texts: [], stopReason: 'refusal' }), findLesson });
    expect((await ask(api, { lessonId: 'L001', question: 'what is DNS' })).status).toBe(422);
  });
});

describe('tutorMessage', () => {
  it('maps each failure to a message a learner can act on', () => {
    expect(tutorMessage(429, { error: 'daily_limit' })).toContain('midnight UTC');
    expect(tutorMessage(429, { error: 'daily_cap' })).toContain('everyone');
    expect(tutorMessage(503, {})).toContain('busy');
    expect(tutorMessage(422, {})).toContain('cannot answer');
    expect(tutorMessage(400, {})).toContain('three characters');
    expect(tutorMessage(500, {})).toContain('Something went wrong');
  });
});
