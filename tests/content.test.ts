import { describe, expect, it } from 'vitest';
import { lessonFrontmatterSchema, referenceSchema } from '@/content/schema';
import { missingSections, validateContent } from '@/lib/content';
import { renderMarkdown, slugify } from '@/lib/markdown';

const validFrontmatter = {
  id: 'L999',
  slug: 'test-lesson',
  module: 'networking-browser',
  order: 1,
  title: 'A test lesson',
  summary: 'A summary that is long enough to pass the schema check.',
  difficulty: 'beginner',
  status: 'planned',
  quiz: [],
  interview: [],
  references: [],
};

describe('lesson frontmatter schema', () => {
  it('accepts a well-formed lesson', () => {
    expect(lessonFrontmatterSchema.safeParse(validFrontmatter).success).toBe(true);
  });

  it('rejects an id that is not L followed by three digits', () => {
    expect(lessonFrontmatterSchema.safeParse({ ...validFrontmatter, id: 'lesson-1' }).success).toBe(false);
  });

  it('rejects a non-kebab-case slug', () => {
    expect(lessonFrontmatterSchema.safeParse({ ...validFrontmatter, slug: 'Bad Slug' }).success).toBe(false);
  });

  it('rejects a quiz whose answer index is not a number', () => {
    const bad = {
      ...validFrontmatter,
      quiz: [{ question: 'Pick one?', options: ['a', 'b'], answer: '0', explanation: 'Because it is.' }],
    };
    expect(lessonFrontmatterSchema.safeParse(bad).success).toBe(false);
  });
});

describe('references', () => {
  const base = {
    title: 'RFC 8446',
    source: 'IETF',
    type: 'rfc',
    difficulty: 'advanced',
    why: 'Defines the TLS 1.3 handshake.',
  } as const;

  it('requires https URLs', () => {
    expect(referenceSchema.safeParse({ ...base, url: 'http://example.com/spec' }).success).toBe(false);
    expect(referenceSchema.safeParse({ ...base, url: 'https://www.rfc-editor.org/rfc/rfc8446' }).success).toBe(true);
  });
});

describe('section checks', () => {
  it('reports every required heading that is absent', () => {
    const missing = missingSections('## What is it\n\ntext\n\n## Trade-offs\n\ntext');
    expect(missing).toContain('Why does it exist');
    expect(missing).not.toContain('What is it');
    expect(missing).not.toContain('Trade-offs');
  });
});

describe('markdown rendering', () => {
  it('slugifies headings into stable ids', () => {
    expect(slugify('Step-by-step execution flow')).toBe('step-by-step-execution-flow');
    expect(slugify('What is `TCP`?')).toBe('what-is-tcp');
  });

  it('produces a table of contents and highlighted code', async () => {
    const { html, toc } = await renderMarkdown(
      '## First\n\ntext\n\n### Sub\n\n```ts\nconst x: number = 1;\n```\n\n## First\n',
    );
    expect(toc.map((t) => t.id)).toEqual(['first', 'sub', 'first-1']);
    expect(html).toContain('class="shiki');
    expect(html).toContain('id="first-1"');
  });

  it('keeps unknown code languages as escaped plain text', async () => {
    const { html } = await renderMarkdown('```nonsense\n<script>x</script>\n```');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>x</script>');
  });
});

describe('repository content', () => {
  it('passes validation with no errors', () => {
    const errors = validateContent().filter((i) => i.level === 'error');
    expect(errors).toEqual([]);
  });
});
