---
id: S126
title: "Some users keep running an old version of the web app for weeks because the service worker serves cached files first"
difficulty: intermediate
module: networking-browser
scale_assumptions: "Hypothetical: a progressive web app with an offline cache; the service worker uses cache-first for all files; about 10 percent of users have not reloaded in three weeks. Numbers are for this exercise."
status: drafted
---

## Problem

After a release, some users see the old interface and call the API with an old contract. Errors appear for those users, and the team cannot force an update because the service worker answers from its cache.

## Constraints

- Users must get updates promptly.
- Offline use must still work for the cached shell.
- The update must not disrupt a user mid-task.

## Naive approach

Tell users to clear their cache.

## Why it fails

Users do not do this, and support time is wasted. It also does not help users who are not aware of the problem.

## Possible solutions

1. **Network-first for HTML and the app shell**, with the cache as fallback when offline. Assets with content hashes can stay cache-first ([Scenario S055](/scenarios/S055)).
2. **Service worker update flow**: the new worker installs, waits, and activates when no page is using the old one, or after the user agrees to reload.
3. **Version the API contract** so old clients get a clear message to update, as in [Scenario S040](/scenarios/S040).

Use options 1 and 2 for the app. Option 3 guards against any remaining old client.

## Recommended architecture

- Service worker caches hashed assets with cache-first and the HTML shell network-first.
- A version check on load compares the app version with the server's and prompts a reload when they differ.
- The worker's `skipWaiting` is used only with a clear prompt, to avoid breaking open forms.

## Execution flow

1. A user opens the app; the HTML comes from the network when online.
2. A new version is detected; the app shows a banner to reload.
3. After reload, the new worker serves the new assets; the old cache is cleaned up.

## Trade-offs

- Network-first HTML is slower on poor connections; the fallback keeps offline use working.
- Reload prompts interrupt users; place them where the user can finish their task.

## Edge cases

- **Forms with unsaved data** must not be lost on reload; warn before reloading.
- **Multiple tabs** running different versions need a shared rule.

## Failure recovery

- A bad release is reverted by publishing the previous version's shell, which the worker fetches.

## Testing strategy

- Deploy two builds in staging; assert a user with the first build sees the banner and the second build after reload.
- Go offline; assert the cached shell still loads.

## Interview cross-questions

1. Why is cache-first wrong for the HTML shell? (Answer: the shell references the current asset names, so a stale shell points to the wrong assets.)
2. What does `skipWaiting` do? (Answer: it makes a waiting worker activate immediately, which can change behaviour under an open page.)
3. Why keep cache-first for hashed assets? (Answer: a hashed name always means the same content.)
