---
id: S193
title: "After moving the site to HTTPS, images and scripts from an old endpoint are blocked, and parts of the page break"
difficulty: beginner
module: networking-browser
scale_assumptions: "Hypothetical: a site moved to HTTPS; a few hundred pages reference images and a script via http:// URLs; browsers block active mixed content and warn about passive content. Numbers are for this exercise."
status: drafted
---

## Problem

Pages load over HTTPS, but some resources are referenced with `http://`. Browsers block the script and warn about the images, so features stop working and the page shows broken images.

## Constraints

- Every resource must load over HTTPS.
- Content in the database that contains old links must also change.
- Third-party resources that do not support HTTPS need a decision.

## Naive approach

Add a meta tag that tells the browser to upgrade requests.

## Why it fails

It helps for some requests but hides the old references in the content, and it does not work for resources that the upgrade cannot serve over HTTPS.

## Possible solutions

1. **Rewrite stored URLs** in content to `https://` and fix the references in templates and code.
2. **Use `Content-Security-Policy: upgrade-insecure-requests`** as a safety net for remaining references, while the rewrite proceeds.
3. **Host or replace** third-party resources that do not serve HTTPS, instead of loading them insecurely.
4. **Redirect** the old endpoint to HTTPS and set HSTS once the site is stable.

Use options 1 and 3 for the real fix, option 2 as a net, and option 4 for ongoing protection.

## Recommended architecture

- A content migration that rewrites URLs in the database, with a report of anything that cannot be upgraded.
- A check in CI or a crawler that flags `http://` references.
- HSTS with a short lifetime first, then longer.

## Execution flow

1. The crawler lists every `http://` reference; the migration rewrites those that have an HTTPS equivalent.
2. The upgrade policy catches the rest during the transition.
3. Once no insecure references remain, the HSTS lifetime is extended.

## Trade-offs

- A broken HTTPS resource after the upgrade is visible to users; test the replacements first.
- HSTS is difficult to undo quickly, so start with a short lifetime.

## Edge cases

- **Embedded content** from third parties that loads its own insecure resources is outside the site's control; check each embed.
- **Old links in emails** and external sites keep pointing to HTTP; the redirect covers them.

## Failure recovery

- A resource that fails to upgrade is replaced or removed, not left on HTTP.

## Testing strategy

- Crawl the site after the migration; assert no `http://` references remain.
- Assert the old endpoint redirects to HTTPS with the same path.

## Interview cross-questions

1. What is mixed content? (Answer: an HTTPS page loading resources over HTTP, which weakens the page's security.)
2. What does the upgrade directive do? (Answer: it asks the browser to request HTTP resources over HTTPS instead.)
3. Why is HSTS irreversible in practice? (Answer: browsers remember it for the stated lifetime, so a short start is safer.)
