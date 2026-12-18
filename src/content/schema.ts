import { z } from 'zod';

/** Status lifecycle for any content item. Only `published` items appear in the reader. */
export const STATUS = ['planned', 'drafted', 'reviewed', 'published'] as const;
export const statusSchema = z.enum(STATUS);

export const DIFFICULTY = ['beginner', 'intermediate', 'advanced'] as const;
export const difficultySchema = z.enum(DIFFICULTY);

/** Where an interview question's "asked at" signal comes from. See research/interview-signals.md. */
export const SIGNAL_SOURCE = ['official', 'company-reported', 'blog', 'author'] as const;
export const signalSourceSchema = z.enum(SIGNAL_SOURCE);

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be kebab-case');

export const referenceSchema = z.object({
  title: z.string().min(3),
  source: z.string().min(2),
  url: z.string().url().startsWith('https://'),
  type: z.enum(['official-docs', 'rfc', 'spec', 'article', 'video', 'book', 'paper', 'repo']),
  difficulty: difficultySchema,
  language: z.enum(['en', 'hi']).default('en'),
  why: z.string().min(10),
});

export const quizSchema = z.object({
  question: z.string().min(5),
  options: z.array(z.string().min(1)).min(2).max(6),
  answer: z.number().int().nonnegative(),
  explanation: z.string().min(10),
});

export const interviewQuestionSchema = z.object({
  question: z.string().min(5),
  level: z.enum(['beginner', 'intermediate', 'advanced', 'senior']),
  answer: z.string().min(20),
  signal_source: signalSourceSchema,
  follow_ups: z.array(z.string().min(5)).default([]),
});

/** One entry of content/manifest.json (the planning manifest; lessons are checked separately). */
export const moduleSchema = z.object({
  id: z.string().regex(/^M\d{2}$/),
  slug,
  title: z.string().min(3),
  days: z.array(z.number().int().min(1).max(30)).min(1),
  topics: z.array(z.string().min(3)).min(1),
  status: statusSchema,
});

export const manifestSchema = z.object({
  version: z.number().int().positive(),
  status_values: z.array(z.string()),
  modules: z.array(moduleSchema).min(1),
  missing_concepts_added: z.array(z.string()).default([]),
});

/** Frontmatter of content/lessons/<module>/<lesson>.md */
export const lessonFrontmatterSchema = z.object({
  id: z.string().regex(/^L\d{3}$/, 'id must look like L001'),
  slug,
  module: slug,
  order: z.number().int().positive(),
  day: z.number().int().min(1).max(30).optional(),
  title: z.string().min(3),
  summary: z.string().min(20),
  difficulty: difficultySchema,
  prerequisites: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  related: z.array(z.string()).default([]),
  status: statusSchema,
  quiz: z.array(quizSchema).default([]),
  interview: z.array(interviewQuestionSchema).default([]),
  references: z.array(referenceSchema).default([]),
});

/** Frontmatter of content/scenarios/<id>.md */
export const scenarioFrontmatterSchema = z.object({
  id: z.string().regex(/^S\d{3}$/, 'id must look like S001'),
  title: z.string().min(3),
  difficulty: difficultySchema,
  module: slug,
  scale_assumptions: z.string().min(10),
  status: statusSchema,
});

/** Frontmatter of content/projects/<id>.md: a capstone-style case study that combines lessons. */
export const projectFrontmatterSchema = z.object({
  id: z.string().regex(/^P\d{2}$/, 'id must look like P01'),
  title: z.string().min(3),
  difficulty: difficultySchema,
  modules: z.array(slug).min(1),
  summary: z.string().min(20),
  status: statusSchema,
});

export type Status = z.infer<typeof statusSchema>;
export type Difficulty = z.infer<typeof difficultySchema>;
export type Reference = z.infer<typeof referenceSchema>;
export type QuizItem = z.infer<typeof quizSchema>;
export type InterviewQuestion = z.infer<typeof interviewQuestionSchema>;
export type ModuleMeta = z.infer<typeof moduleSchema>;
export type LessonFrontmatter = z.infer<typeof lessonFrontmatterSchema>;
export type ScenarioFrontmatter = z.infer<typeof scenarioFrontmatterSchema>;
export type ProjectFrontmatter = z.infer<typeof projectFrontmatterSchema>;

/**
 * Headings every lesson must contain (matched case-insensitively as "## <heading>" prefixes).
 * Taken from the brief's content structure; the validator enforces this set.
 */
export const REQUIRED_SECTIONS = [
  'What is it',
  'Why does it exist',
  'Prerequisites',
  'How it works internally',
  'Step-by-step execution flow',
  'Architecture',
  'Real-world analogy',
  'Practical example',
  'Production-level code',
  'Trade-offs',
  'Performance implications',
  'Security considerations',
  'Scalability considerations',
  'Common mistakes',
  'Edge cases and failure scenarios',
  'Debugging and troubleshooting',
  'Best practices',
  'Frequently asked questions',
  'Interview questions',
  'Practical assignment',
  'Revision notes',
  'Further reading',
] as const;
export type Manifest = z.infer<typeof manifestSchema>;
