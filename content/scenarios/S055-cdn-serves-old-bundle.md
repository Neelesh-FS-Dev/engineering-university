---
id: S055
title: "After a release, some users get the old JavaScript bundle and the page breaks"
difficulty: intermediate
module: networking-browser
scale_assumptions: "Hypothetical: a single-page app loads /assets/app.js from a CDN with a one-hour cache; the HTML references the new bundle; some browsers still run old HTML from their cache. Numbers are for this exercise."
status: drafted
---

## Problem

After a release, some users see a blank page or errors such as a missing chunk. The HTML they load references a bundle name that no longer exists on the CDN, or their cached HTML points to old assets the CDN has removed.

## Constraints

- Old and new bundles must both be available during the rollout.
- Users must get fresh HTML quickly after a release.
- The fix must work for every CDN and browser the app supports.

## Naive approach

Purge the CDN cache on every release.

## Why it fails

A purge is slow to propagate and does nothing for browsers that already cached the HTML. Removing the old bundle at the same time breaks anyone still running the old page.

## Possible solutions

1. **Content-hashed asset names.** Bundles are named by their content hash, and each release keeps old assets available for a retention window, so old HTML still works.
2. **Short cache on HTML** (`Cache-Control: no-cache` or a short `max-age`) and long, immutable cache on hashed assets.
3. **Detect and reload.** When a chunk fails to load, the app reloads once, fetching fresh HTML. The standard pattern is described in the [MDN Cache-Control reference](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control).

Use all three. Hashing keeps old assets valid, the header split gets fresh HTML, and the reload handles the rest.

## Recommended architecture

- Build output names files with a content hash.
- HTML: `Cache-Control: no-cache`; assets: `Cache-Control: public, max-age=31536000, immutable`.
- Old assets retained on the CDN for at least the longest session length.

## Execution flow

1. Release publishes new hashed assets alongside the old ones.
2. New HTML references new assets; returning users with cached old HTML still load old assets that remain available.
3. If a chunk is missing, the error handler reloads the page once.

## Trade-offs

- Retaining old assets increases storage; prune on a schedule.
- The reload handler must avoid a loop; limit it to one reload per session.

## Edge cases

- **Service worker** serving stale HTML. The worker must check for updates on navigation.
- **Users offline** during a deploy; cached assets must match their cached HTML.

## Failure recovery

- A bad release can be reverted by pointing HTML back to the previous build, because its assets are still present.

## Testing strategy

- Deploy twice in staging; load the first build's HTML and assert its chunks still resolve.
- Assert the HTML response carries `no-cache` and the asset response carries `immutable`.

## Interview cross-questions

1. Why are hashed names safe to cache for a year? (Answer: a change to the content gives a new name, so the old URL never points to different content.)
2. Why must HTML not be cached long? (Answer: it is the only file that points to the current asset names.)
3. What is the reload guard for? (Answer: preventing an infinite reload when the failure is not about a stale page.)
