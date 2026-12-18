import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import {
  REQUIRED_SECTIONS,
  lessonFrontmatterSchema,
  manifestSchema,
  scenarioFrontmatterSchema,
  projectFrontmatterSchema,
  type ProjectFrontmatter,
  type LessonFrontmatter,
  type Manifest,
  type ScenarioFrontmatter,
} from '@/content/schema';

export const CONTENT_DIR = path.join(process.cwd(), 'content');

export type LessonFile = {
  file: string; // path relative to content/
  data: unknown; // raw frontmatter, validated separately
  body: string;
};

export type Lesson = LessonFrontmatter & {
  file: string;
  body: string;
  moduleTitle: string;
  moduleOrder: number;
  readingMinutes: number;
  wordCount: number;
};

export type Scenario = ScenarioFrontmatter & { file: string; body: string };
export type Project = ProjectFrontmatter & { file: string; body: string };

export type ValidationIssue = { level: 'error' | 'warning'; file: string; message: string };

function walkMarkdown(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walkMarkdown(full);
    return entry.name.endsWith('.md') ? [full] : [];
  });
}

const rel = (abs: string) => path.relative(CONTENT_DIR, abs).split(path.sep).join('/');

export function readManifest(): Manifest {
  const raw = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, 'manifest.json'), 'utf8'));
  return manifestSchema.parse(raw);
}

/** Headings found in a body, lowercased, without the "## " prefix. */
export function h2Headings(body: string): string[] {
  return body
    .split('\n')
    .filter((line) => line.startsWith('## '))
    .map((line) => line.slice(3).trim().toLowerCase());
}

/** A required section is present when some "## " heading starts with its name. */
export function missingSections(body: string): string[] {
  const headings = h2Headings(body);
  return REQUIRED_SECTIONS.filter(
    (name) => !headings.some((h) => h.startsWith(name.toLowerCase())),
  );
}

export function readLessonFiles(): LessonFile[] {
  return walkMarkdown(path.join(CONTENT_DIR, 'lessons')).map((abs) => {
    const parsed = matter(fs.readFileSync(abs, 'utf8'));
    return { file: rel(abs), data: parsed.data, body: parsed.content };
  });
}

export function readProjectFiles(): LessonFile[] {
  return walkMarkdown(path.join(CONTENT_DIR, 'projects')).map((abs) => {
    const parsed = matter(fs.readFileSync(abs, 'utf8'));
    return { file: rel(abs), data: parsed.data, body: parsed.content };
  });
}

export function readScenarioFiles(): LessonFile[] {
  return walkMarkdown(path.join(CONTENT_DIR, 'scenarios')).map((abs) => {
    const parsed = matter(fs.readFileSync(abs, 'utf8'));
    return { file: rel(abs), data: parsed.data, body: parsed.content };
  });
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/**
 * Validate every content file. Returns issues; errors block the build.
 * A lesson is `published` only when it has no errors; `drafted` lessons may have missing sections
 * (reported as warnings) so work in progress can be previewed.
 */
export function validateContent(): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const err = (file: string, message: string) => issues.push({ level: 'error', file, message });
  const warn = (file: string, message: string) => issues.push({ level: 'warning', file, message });

  let manifest: Manifest | null = null;
  try {
    manifest = readManifest();
  } catch (e) {
    err('manifest.json', `invalid manifest: ${(e as Error).message}`);
  }
  const moduleSlugs = new Set(manifest?.modules.map((m) => m.slug) ?? []);

  const ids = new Map<string, string>();
  const lessonSlugs = new Set<string>();
  const parsed: { file: string; data: LessonFrontmatter; body: string }[] = [];

  for (const f of readLessonFiles()) {
    const result = lessonFrontmatterSchema.safeParse(f.data);
    if (!result.success) {
      for (const issue of result.error.issues) {
        err(f.file, `${issue.path.join('.') || 'frontmatter'}: ${issue.message}`);
      }
      continue;
    }
    const data = result.data;
    parsed.push({ file: f.file, data, body: f.body });

    const expectedDir = data.module;
    if (!f.file.startsWith(`lessons/${expectedDir}/`)) {
      err(f.file, `file must live under lessons/${expectedDir}/`);
    }
    if (manifest && !moduleSlugs.has(data.module)) {
      err(f.file, `module "${data.module}" is not in manifest.json`);
    }
    if (ids.has(data.id)) err(f.file, `duplicate id ${data.id} (also in ${ids.get(data.id)})`);
    ids.set(data.id, f.file);
    const key = `${data.module}/${data.slug}`;
    if (lessonSlugs.has(key)) err(f.file, `duplicate lesson slug ${key}`);
    lessonSlugs.add(key);

    const missing = missingSections(f.body);
    if (missing.length) {
      const msg = `missing sections: ${missing.join('; ')}`;
      if (data.status === 'published' || data.status === 'reviewed') err(f.file, msg);
      else warn(f.file, msg);
    }

    for (const q of data.quiz) {
      if (q.answer >= q.options.length) err(f.file, `quiz answer index ${q.answer} out of range`);
    }
    if (data.status === 'published' && data.interview.length === 0) {
      err(f.file, 'published lesson needs at least one interview question');
    }
    if (data.status === 'published' && data.references.length === 0) {
      err(f.file, 'published lesson needs at least one reference');
    }
  }

  // Cross-file checks: prerequisite and related ids must exist.
  for (const p of parsed) {
    for (const ref of [...p.data.prerequisites, ...p.data.related]) {
      if (!ids.has(ref)) err(p.file, `unknown lesson id ${ref}`);
    }
  }

  const scenarioIds = new Set<string>();
  for (const s of readScenarioFiles()) {
    const result = scenarioFrontmatterSchema.safeParse(s.data);
    if (!result.success) {
      for (const issue of result.error.issues) {
        err(s.file, `${issue.path.join('.') || 'frontmatter'}: ${issue.message}`);
      }
      continue;
    }
    if (scenarioIds.has(result.data.id)) err(s.file, `duplicate scenario id ${result.data.id}`);
    scenarioIds.add(result.data.id);
    if (manifest && !moduleSlugs.has(result.data.module)) {
      err(s.file, `module "${result.data.module}" is not in manifest.json`);
    }
  }

  const projectIds = new Set<string>();
  for (const pr of readProjectFiles()) {
    const result = projectFrontmatterSchema.safeParse(pr.data);
    if (!result.success) {
      for (const issue of result.error.issues) err(pr.file, `${issue.path.join('.') || 'frontmatter'}: ${issue.message}`);
      continue;
    }
    if (projectIds.has(result.data.id)) err(pr.file, `duplicate project id ${result.data.id}`);
    projectIds.add(result.data.id);
    for (const m of result.data.modules) {
      if (manifest && !moduleSlugs.has(m)) err(pr.file, `module "${m}" is not in manifest.json`);
    }
  }

  return issues;
}

let cache: { lessons: Lesson[]; manifest: Manifest; scenarios: Scenario[]; projects: Project[] } | null = null;

/** Load published-or-drafted content for rendering. Throws if validation has errors. */
export function loadContent() {
  if (cache) return cache;
  const issues = validateContent();
  const errors = issues.filter((i) => i.level === 'error');
  if (errors.length) {
    throw new Error(
      `Content validation failed:\n${errors.map((e) => `  ${e.file}: ${e.message}`).join('\n')}`,
    );
  }

  const manifest = readManifest();
  const order = new Map(manifest.modules.map((m, i) => [m.slug, i]));
  const titles = new Map(manifest.modules.map((m) => [m.slug, m.title]));

  const lessons: Lesson[] = readLessonFiles()
    .map((f) => {
      const data = lessonFrontmatterSchema.parse(f.data);
      const wc = words(f.body);
      return {
        ...data,
        file: f.file,
        body: f.body,
        moduleTitle: titles.get(data.module) ?? data.module,
        moduleOrder: order.get(data.module) ?? 999,
        wordCount: wc,
        readingMinutes: Math.max(1, Math.round(wc / 220)),
      };
    })
    .sort((a, b) => a.moduleOrder - b.moduleOrder || a.order - b.order);

  const scenarios: Scenario[] = readScenarioFiles().map((s) => ({
    ...scenarioFrontmatterSchema.parse(s.data),
    file: s.file,
    body: s.body,
  }));

  const projects: Project[] = readProjectFiles().map((p) => ({
    ...projectFrontmatterSchema.parse(p.data),
    file: p.file,
    body: p.body,
  }));

  cache = { lessons, manifest, scenarios, projects };
  return cache;
}

/** Previous and next lessons in reading order, across modules. */
export function neighbours(lessons: Lesson[], id: string) {
  const i = lessons.findIndex((l) => l.id === id);
  return {
    prev: i > 0 ? lessons[i - 1] : undefined,
    next: i >= 0 && i < lessons.length - 1 ? lessons[i + 1] : undefined,
  };
}
