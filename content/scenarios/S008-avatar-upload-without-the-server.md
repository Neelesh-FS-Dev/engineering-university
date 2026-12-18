---
id: S008
title: "Users upload avatars, and some of the files are not images"
difficulty: intermediate
module: aws-cloud
scale_assumptions: "Hypothetical: 20,000 avatar uploads per day; files up to 2 MB; a small share of uploads are malicious or corrupted; the application must not serve an unvalidated file. Numbers are for this exercise."
status: drafted
---

## Problem

Avatars are uploaded through the API server, which holds large request bodies in memory and writes them to storage. Some files are not images: one is an HTML page with a script, others are huge. The team asks how to upload safely and at scale.

## Constraints

- Large request bodies must not pass through the application servers.
- Only valid images may be served to other users.
- The upload must be limited in size and type by something the client cannot change.

## Naive approach

The API receives a multipart form, reads the file into memory, checks the file extension, and writes it to a public bucket.

## Why it fails

- The server holds every upload in memory, so bursts of large files exhaust it.
- The extension and the declared content type are both chosen by the client.
- Files in a public location are served immediately, including unvalidated ones.

## Possible solutions

1. **Presigned POST with conditions.** The server signs a policy with a size range, a content type and a key prefix, and the browser uploads directly to storage. S3 enforces the conditions. The helper in `src/lib/uploads.ts` builds this policy, and its tests decode and check it.
2. **Quarantine then promote.** Uploads land in a quarantine prefix that is never served. A worker inspects the real content (magic bytes, dimensions), re-encodes it into a canonical format, and copies it to the public prefix.
3. **Database status.** The avatar is shown only when its record is marked valid.

Use all three. The signed policy limits what can be uploaded, the worker decides what is valid, and the status decides what users see.

## Recommended architecture

- The API issues a presigned POST for `quarantine/users/<id>/` with a 2 MB limit and an allow-list of types.
- A bucket notification triggers the validation worker.
- The worker writes the canonical image to `public/` and updates the user's avatar status.

## Execution flow

1. The client asks for an upload. The API checks the session and returns the signed policy.
2. The browser posts the file to S3 directly. A 5 MB file is rejected by S3 because the policy allows 2 MB.
3. The worker decodes the image. An HTML file with a script fails decoding and is deleted from quarantine.
4. A valid image is re-encoded, stored in `public/`, and the avatar status becomes `ready`.

## Trade-offs

- Re-encoding removes metadata and malicious payloads but costs CPU and can change an image's appearance slightly.
- Presigned uploads move the bytes away from your servers, but you must keep the validation pipeline running.

## Edge cases

- **A valid image with a false extension.** The worker decides by content, not by name.
- **Overwriting another user's object.** The key prefix in the policy and a server-generated file name prevent this.
- **Upload succeeded, worker crashed.** The object stays in quarantine; a sweep finds quarantine objects with no database record or a pending status.

## Failure recovery

- A worker backlog delays avatars but does not expose unvalidated files, because nothing is served from quarantine.
- Rejected files are deleted after a retention window, and the user is told which check failed.

## Testing strategy

- Unit test the policy conditions (already covered in `tests/uploads.test.ts`).
- Upload a valid PNG, an oversized file, an HTML file named `avatar.png`, and a file with `../` in its name, and assert each outcome.
- Check that nothing in quarantine is reachable from a public URL.

## Interview cross-questions

1. Why is a presigned PUT not enough? (Answer: it signs the request but cannot limit the body size; a presigned POST policy can.)
2. Why is the file extension not a validation? (Answer: the client chooses it. Validation is by the bytes the worker reads.)
3. Who can read the quarantine prefix? (Answer: only the worker's role; the policy in [Lesson L020](/learn/aws-cloud/aws-cloud-architecture-and-terraform) shows the least-privilege form.)
