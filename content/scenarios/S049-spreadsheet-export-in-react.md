---
id: S049
title: "Exporting a 200,000-row table in the browser freezes the tab"
difficulty: intermediate
module: js-ts-internals
scale_assumptions: "Hypothetical: a browser table with 200,000 rows already loaded; export builds a CSV string and creates a Blob; the tab freezes for 6 seconds on a laptop. Numbers are for this exercise."
status: drafted
---

## Problem

The export button builds the whole CSV in one synchronous loop and then creates a large Blob. The tab stops responding for several seconds, and users press the button again, which starts another export.

## Constraints

- The UI must stay responsive during the export.
- Memory must stay reasonable on a laptop.
- The export must complete for the full dataset.

## Naive approach

```js
const lines = rows.map(toCsv).join('\n');
download(new Blob([lines], { type: 'text/csv' }));
```

## Why it fails

The map and join run on the main thread without yielding, so no input or paint happens until they finish. The string and the array are both held in memory at once.

## Possible solutions

1. **Run the work in a Web Worker** so the main thread stays free. The worker builds chunks and posts them back, and the page shows progress.
2. **Yield between chunks** with `await` on a timer or `scheduler.yield()` where supported, to keep the UI responsive in small steps.
3. **Stream to a file** with the File System Access API or a service worker download, so the whole file is never held in memory at once.

Use option 1 as the default. Option 2 is simpler when workers are not available. Option 3 suits very large exports.

## Recommended architecture

- Worker receives the rows (or fetches them), produces CSV chunks, and posts progress.
- The page shows a progress bar and a cancel button.
- The Blob is built from chunks, so memory is close to the final size only once.

## Execution flow

1. The user clicks export; the button is disabled and a progress bar appears.
2. The worker processes 5,000 rows per message and reports progress.
3. The page assembles the Blob and starts the download.

## Trade-offs

- Workers cannot touch the DOM and must receive data by message, which copies it unless transferred.
- Chunked output still produces a full file in memory at the end.

## Edge cases

- **The user closes the tab** during export; nothing is saved, and the worker is terminated.
- **Values with commas or quotes** must be escaped, as in the server-side case in [Scenario S027](/scenarios/S027).

## Failure recovery

- A failed worker shows an error and offers a server-side export as a fallback for large sets.

## Testing strategy

- Measure long tasks in the browser performance panel during the export; assert none exceed 50 ms.
- Assert the CSV for a fixture with quotes and newlines parses back to the same rows.

## Interview cross-questions

1. Why does a long loop freeze the page? (Answer: the browser runs JavaScript and paints on one main thread; a long task blocks both.)
2. What is the cost of a worker? (Answer: data is copied when posted, unless transferred.)
3. When should the export move to the server? (Answer: when the data set is too large for the browser's memory.)
