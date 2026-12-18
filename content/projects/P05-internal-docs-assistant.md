---
id: P05
title: "Internal docs assistant with tenant isolation"
difficulty: advanced
modules: [genai-agents, auth-security, databases]
summary: "Answer employee questions from company documents with citations, where no answer can ever include another tenant's content."
status: drafted
---

## Problem

A company wants an assistant that answers questions from its handbook, policies and runbooks. The same system serves several business units with different document access. Answers must cite sources, admit when the documents do not answer, and never reveal restricted content.

## Requirements

- Ingest documents with access metadata and versions.
- Retrieve only what the user may read, before the prompt is built ([Lesson L023](/learn/genai-agents/rag-retrieval-augmented-generation)).
- Every answer lists the chunks it used, and the code checks those citations.
- A labelled evaluation set measures retrieval recall and faithfulness.

## Architecture

- Ingestion worker: cleans, chunks by heading, embeds, stores chunks with tenant and permission metadata in PostgreSQL with pgvector.
- Query path: resolve the user from the session, build the permission filter, run hybrid retrieval, build the prompt with source IDs, call the model, validate citations, log everything.
- Authorisation: groups map to document permissions; a changed permission must take effect on the next query.

## Key decisions to record

- Filter placement: in the query, never in the prompt.
- Chunk size, chosen by the evaluation set rather than by intuition.
- What is logged, and who can read the logs.

## Milestones

1. Ingestion of one tenant's documents with the chunking in `src/lib/rag.ts`.
2. Retrieval with the permission filter and a test that other tenants' chunks never appear.
3. Prompt assembly with the injection-resistant instructions from the lesson.
4. An evaluation set of 30 questions and a report.

## Tests to write

- Two tenants with overlapping topics: no cross-tenant chunk in results, prompt or citations.
- A document containing an instruction to reveal other documents: the answer does not comply.
- A citation the code did not retrieve is rejected.
- A permission removed from a group is respected on the next query.

## Definition of done

The isolation tests run in CI, the evaluation report is published with the model and chunk settings used, and the assistant refuses when the sources are silent.

## Extensions

Feedback buttons that feed the evaluation set, and a reranker tuned on the same questions.
