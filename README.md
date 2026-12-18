# Engineering University

A personal full stack engineering curriculum. Lessons, interview questions and real-world scenarios are
plain Markdown files in this repository, checked by a schema before every build. The reader is a Next.js
App Router app that works without an account.

Planning, decisions and progress live in [PLAN.md](PLAN.md). The interview research is in
[research/interview-signals.md](research/interview-signals.md).

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit and integration tests
npm run test:e2e   # browser tests against the production build (run npm run build first)
npm run validate   # content checks only
npm run build      # validate, then production build
```

Requires Node.js 18.18 or later (tested with Node 26).

## Content

| Path | What it holds |
|---|---|
| `content/manifest.json` | The planning manifest: 22 modules mapped to the 30-day roadmap, with topics and status. |
| `content/lessons/<module>/<slug>.md` | One lesson. Frontmatter holds metadata, quiz, interview questions and sources. |
| `content/scenarios/S###-*.md` | Real-world engineering scenarios with stated scale assumptions. |
| `src/content/schema.ts` | The Zod schemas and the list of required lesson sections. |

A lesson must have `id` (L001 form), a `module` that exists in the manifest, a unique slug, and a valid
status. A `published` or `reviewed` lesson must contain every required section, at least one interview
question, and at least one source. `drafted` lessons may be missing sections; the validator reports them
as warnings. The build fails on any error.

Interview questions carry a `signal_source`. Only `official` or `company-reported` may say that a company
asked the question. Everything currently written is `author` or `blog`.

## Architecture

- **Next.js App Router** with static generation for lessons, scenarios and module pages.
- **Build-time highlighting** with Shiki, and Markdown rendering with `marked`. Content is trusted repository text.
- **Learner state** (completion, bookmarks, notes, reading size) lives in `localStorage` in phase 1.
- **Supabase** stores the same state for signed-in users, once sync is wired up. The migration is in
  `supabase/migrations/0001_learner_state.sql` with row-level security on every table.

## Verified so far

- Content validator: passes on the current content (29 lessons, 200 scenarios, 10 projects; 0 errors, 0 warnings).
- TypeScript strict mode: passes.
- Vitest: 156 tests in 21 files, covering the schema, renderer, content, learning tools, tutor route, sync, observability, the MCP lab and the inverted index.
- Playwright: 23 browser tests against the production build, including axe accessibility checks on ten pages and the command palette.
- Production build: every page pre-renders, and an unknown lesson returns 404.
- Learner-state migration: tested on PostgreSQL 16 with RLS. Cross-user inserts, reads and updates are blocked.
- Lab results are recorded in each lesson's practical example, together with what was and was not run.
- Reference URLs were checked with HTTP requests. Sites that block automated requests were left out.

## Not done yet

See the progress log in [PLAN.md](PLAN.md). In short:

- The AI tutor is unit-tested with a fake caller only. It has not been called against the live Anthropic API.
- Supabase sync is unit-tested only. It has not run against a live Supabase project.
- Elasticsearch, Kafka, Kubernetes, Terraform, AWS and Docker have not been run. Lessons L016, L019, L020 and L026 say so.
- Every lesson is `drafted`. None has been reviewed or published.
- Export notes are not built.
- The CI workflow has not run on GitHub, and the app has not been deployed.

## Deploying to Vercel

`vercel.json` sets the framework to Next.js, installs with `npm ci` and builds with `npm run build`, which validates the content first.

1. Import this folder as a Vercel project.
2. Set the variables in `.env.example` in the Vercel project settings. The app runs without them.
3. Apply `supabase/migrations/0001_learner_state.sql` in the Supabase SQL editor before enabling sync.

Deployment has not been run yet.
