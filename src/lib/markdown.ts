import { Marked, type Token, type Tokens } from 'marked';
import { codeToHtml, bundledLanguages, type BundledLanguage } from 'shiki';

export type TocEntry = { depth: 2 | 3; text: string; id: string };

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** URL-safe heading id, stable across builds. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function* walk(tokens: Token[]): Generator<Tokens.Code> {
  for (const t of tokens) {
    if (t.type === 'code') yield t as Tokens.Code;
    const children = (t as { tokens?: Token[] }).tokens;
    if (children) yield* walk(children);
    const items = (t as { items?: Token[] }).items;
    if (items) yield* walk(items);
  }
}

const codeKey = (lang: string, text: string) => `${lang}\u0000${text}`;

/**
 * Render lesson Markdown to HTML with Shiki-highlighted code blocks and a table of contents.
 * Shiki is async, so every code block is highlighted before the synchronous marked render.
 * Content is authored in this repository and trusted; no user input reaches this function.
 */
export async function renderMarkdown(md: string): Promise<{ html: string; toc: TocEntry[] }> {
  const tokens = new Marked().lexer(md);

  const highlighted = new Map<string, string>();
  for (const block of walk(tokens)) {
    const requested = (block.lang ?? '').trim().split(/\s+/)[0] ?? '';
    if (requested === 'mermaid') continue; // drawn in the browser by MermaidDiagrams
    const lang = requested && requested in bundledLanguages ? (requested as BundledLanguage) : 'text';
    const key = codeKey(requested, block.text);
    if (highlighted.has(key)) continue;
    const html =
      lang === 'text'
        ? `<pre class="shiki-fallback"><code>${esc(block.text)}</code></pre>`
        : // github-dark colours comments #6a737d, which is 3.0:1 on the code background. Lift it to 4.8:1.
          (await codeToHtml(block.text, { lang, theme: 'github-dark' })).replace(/#6a737d/gi, '#8b949e');
    highlighted.set(key, html);
  }

  const toc: TocEntry[] = [];
  const seen = new Map<string, number>();

  const marked = new Marked({
    renderer: {
      code({ text, lang }) {
        const requested = (lang ?? '').trim().split(/\s+/)[0] ?? '';
        if (requested === 'mermaid') return `<pre class="mermaid-src"><code>${esc(text)}</code></pre>\n`;
        return highlighted.get(codeKey(requested, text)) ?? `<pre><code>${esc(text)}</code></pre>`;
      },
      heading({ tokens: inline, depth }) {
        const text = this.parser.parseInline(inline);
        const plain = text.replace(/<[^>]+>/g, '');
        const base = slugify(plain) || 'section';
        const n = seen.get(base) ?? 0;
        seen.set(base, n + 1);
        const id = n === 0 ? base : `${base}-${n}`;
        if (depth === 2 || depth === 3) toc.push({ depth, text: plain, id });
        return `<h${depth} id="${id}">${text}</h${depth}>\n`;
      },
    },
  });

  return { html: marked.parse(md, { async: false }) as string, toc };
}
