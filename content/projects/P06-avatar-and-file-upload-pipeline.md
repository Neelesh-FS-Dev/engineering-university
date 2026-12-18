---
id: P06
title: "Avatar and file upload pipeline"
difficulty: intermediate
modules: [aws-cloud, auth-security, backend-frameworks]
summary: "Let users upload images directly to storage, validate them by content in a quarantine pipeline, and publish only the safe result."
status: drafted
---

## Problem

Users upload profile images. Uploads must not pass through application servers, invalid or malicious files must never be served, and a failed validation must be explained to the user.

## Requirements

- Presigned POST with size, type and key-prefix conditions ([Lesson L020](/learn/aws-cloud/aws-cloud-architecture-and-terraform)).
- Quarantine, then validation by content, then publish.
- Status visible to the user: pending, ready, rejected with a reason.
- Expired or repeated upload requests are handled cleanly.

## Architecture

- API: session check, pending-upload record, signed policy (`src/lib/uploads.ts`).
- Storage: a quarantine prefix with no public access; a public prefix for validated images.
- Worker: triggered by storage events; decodes the image, re-encodes it, writes the public copy, updates status.
- Cleanup: a sweep removes quarantine objects whose records never completed.

## Key decisions to record

- Re-encode versus inspect-only: what is lost and gained.
- Which failure reasons to show users.
- Retention for rejected files.

## Milestones

1. Policy generation and the upload form using the signed fields.
2. Validation worker with fixtures: valid PNG, oversized file, HTML disguised as an image.
3. Status endpoint and user-facing messages.
4. Sweep job and its test.

## Tests to write

- Policy conditions (already in `tests/uploads.test.ts`).
- Each fixture produces the expected status.
- Nothing in quarantine is reachable from a public URL.
- The sweep is safe to run twice.

## Definition of done

The fixture suite passes, the public bucket has block-public-access enabled, and the worker's IAM role is reviewed against the policy in the lesson.

## Extensions

Virus scanning as an extra worker stage, and resumable uploads for large files.
