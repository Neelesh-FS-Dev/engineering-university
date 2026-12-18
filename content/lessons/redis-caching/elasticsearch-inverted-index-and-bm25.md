---
id: L026
slug: elasticsearch-inverted-index-and-bm25
module: redis-caching
order: 2
day: 12
title: "Search with an inverted index: analyzers, postings and BM25 relevance"
summary: "How a full-text search engine such as Elasticsearch turns text into terms, stores postings in an inverted index, and ranks documents with BM25, including why term frequency saturates and long documents are penalised. An in-repo inverted index with BM25 was built and tested. No Elasticsearch cluster was run in this lesson: an attempt to start one was blocked, so every statement about Elasticsearch comes from its documentation and the in-repo model."
difficulty: intermediate
prerequisites: [L011, L009]
tags: [elasticsearch, search, inverted-index, bm25, analyzers, relevance, reindexing, full-text]
related: [L011, L023, L008]
status: drafted
quiz:
  - question: "Why does a full-text search engine use an inverted index instead of scanning each document for the query words?"
    options:
      - "Because scanning is impossible in any language."
      - "Because the index maps each term straight to the documents that contain it, so a query reads only the postings for its own terms."
      - "Because inverted indexes store the entire text in reverse."
      - "Because it removes the need for analysers."
    answer: 1
    explanation: "A posting list gives, for each term, the documents and frequencies that contain it. A query touches only the lists for its terms, which is why the lookup scales with the number of matching documents rather than the size of the corpus."
  - question: "In BM25, what does the parameter k1 control?"
    options:
      - "How much document length affects the score."
      - "How quickly extra occurrences of a term stop adding to the score (term frequency saturation)."
      - "The number of results returned."
      - "The stopword list."
    answer: 1
    explanation: "k1 sets the saturation curve. A larger k1 lets repeated terms keep adding to the score for longer. The Elasticsearch default is 1.2. The parameter b controls length normalisation, with a default of 0.75."
  - question: "You change the analyzer on a text field from the standard analyzer to one with stemming. What must happen for existing documents to match the new analysis?"
    options:
      - "Nothing; analysis happens at query time only."
      - "The documents must be reindexed, because the terms stored in the index were produced by the old analyzer."
      - "The cluster must be restarted."
      - "The field must be converted to a keyword."
    answer: 1
    explanation: "Indexing stores analysed terms. A query analysed with the new analyzer will not match terms stored by the old one, so the data must be re-analysed into a new index and the alias switched over."
interview:
  - question: "How does a search engine decide which document is the most relevant to a query?"
    level: intermediate
    answer: "It analyses the query into terms, looks up each term's postings, and scores each candidate document. BM25, the default in Elasticsearch, combines how often a term appears in the document (with diminishing returns), how rare the term is across the corpus (idf), and the document's length compared with the average. Rare matching terms and focused documents score higher."
    signal_source: author
    follow_ups:
      - "Why does a rare term matter more than a common one?"
      - "What does length normalisation protect against?"
  - question: "A product search returns irrelevant results for queries with plural words. What do you investigate first?"
    level: intermediate
    answer: "I check the analyzer on the field: whether it stems or lowercases consistently, and whether the same analyzer is used at index time and query time. A mismatch means 'shoes' is stored differently from the query term 'shoe'. I would test the analyzer with the analyze API on sample strings before changing any mapping, and plan a reindex if the mapping changes."
    signal_source: author
    follow_ups:
      - "What is the difference between a keyword field and a text field?"
      - "How would you measure whether a relevance change helped?"
  - question: "When would you choose a relational index over a search engine for text queries?"
    level: senior
    answer: "A database index on a column serves exact matches, ranges and prefix searches well. Relevance ranking over free text, stemming, phrase queries and fuzzy matching are the job of a search engine. For a small catalogue with simple filters, a database index is simpler to operate. The extra cost of a search engine, an index to keep in sync with the source of truth, is worth paying when ranking and text analysis are part of the product."
    signal_source: author
    follow_ups:
      - "How would you keep the search index in sync with the database?"
      - "What happens to search while a reindex is running?"
references:
  - title: "Similarity module: BM25 (default)"
    source: "Elasticsearch reference"
    url: "https://www.elastic.co/guide/en/elasticsearch/reference/current/index-modules-similarity.html"
    type: official-docs
    difficulty: intermediate
    language: en
    why: "Confirms that BM25 is the default similarity and documents k1 (default 1.2) and b (default 0.75)."
  - title: "Text analysis"
    source: "Elasticsearch reference"
    url: "https://www.elastic.co/guide/en/elasticsearch/reference/current/analysis.html"
    type: official-docs
    difficulty: intermediate
    language: en
    why: "Describes analyzers as character filters, a tokenizer and token filters, which is the step the lab's tokenize function simplifies."
  - title: "Okapi BM25"
    source: "Wikipedia"
    url: "https://en.wikipedia.org/wiki/Okapi_BM25"
    type: article
    difficulty: intermediate
    language: en
    why: "Gives the BM25 formula and the meaning of its parameters, which the lab's scorer implements."
---

## What is it

**Full-text search** finds documents that contain the words of a query and ranks them by how well they match. Elasticsearch, OpenSearch and Lucene do this with an **inverted index**: a mapping from each term to the list of documents that contain it, called a **posting list**. An **analyzer** produces the terms, by splitting text into tokens and normalising them, for example by lowercasing and removing stopwords. **Relevance scoring** orders the matching documents. Elasticsearch's default is **BM25**.

## Why does it exist

Scanning every document for every query does not scale, and a database `LIKE '%word%'` cannot rank by relevance or match word forms. A search engine needs three things a database index does not provide by default: an analysed view of text, a fast term-to-document lookup, and a scoring function that prefers documents where the query terms are rare and the document is focused.

## Prerequisites

Read [L011, Redis, caching strategies and stampedes](redis-caching-strategies-and-stampedes.md) for the caching layer that often sits in front of search. Read [L009, B-tree indexes and query plans](../indexing-query/b-tree-indexes-and-query-plans.md) to compare a database index with an inverted index: a B-tree answers ordered lookups on a key, an inverted index answers "which documents contain this term".

## How it works internally

**Analysis.** Elasticsearch describes an analyzer as optional character filters, one tokenizer and zero or more token filters. The lab's `tokenize` does the common subset: lowercase, split on any run of characters that are not letters or digits, and drop stopwords. Whatever the analyzer produces at index time must match what it produces at query time, or the query terms will not be in the index.

**Postings.** `buildIndex` walks each document's terms and records, for each term, a map from document id to term frequency. The lab's `postings.get('retry')` returns the documents and their counts. A query needs only the posting lists for its own terms.

**Inverse document frequency.** A term that appears in few documents is more informative. Lucene's BM25 uses `idf = ln(1 + (N − n + 0.5) / (n + 0.5))`, where `N` is the document count and `n` the number of documents containing the term. The formula stays positive even for a term present in every document.

**Term frequency with saturation.** The score for a term in a document is `idf × tf × (k1 + 1) / (tf + k1 × (1 − b + b × |D| / avgdl))`. As `tf` grows the fraction approaches `k1 + 1`, so extra occurrences add less and less. Three mentions of a word do not score three times one mention.

**Length normalisation.** `|D|` is the document's length in terms and `avgdl` is the average length. A long document gets a larger denominator, so the same `tf` scores lower. `b` controls how strongly length matters: at `b = 0` length has no effect. Elasticsearch's defaults are `k1 = 1.2` and `b = 0.75`, as stated in its similarity documentation.

## Step-by-step execution flow

1. Each document's text goes through the analyzer. Its terms update the postings and its length is recorded.
2. The index stores the document count and the average length.
3. A query is analysed with the same rules and reduced to a set of unique terms.
4. For each query term, the scorer walks its posting list. For each document in the list it computes the BM25 contribution and adds it to that document's score.
5. Documents are sorted by score, ties are broken by id so results are stable, and the top `limit` are returned.

## Architecture

```
document text ─► analyzer ─► terms ─► inverted index
                                        term → {docId → tf}
                                        docId → length
                                        N, avgdl

query text ─► same analyzer ─► unique terms ─► posting lists ─► BM25 sum ─► ranked hits
```

In Elasticsearch the same pieces exist: an index is split into shards, each shard holds Lucene segments with postings, and a query is sent to every shard and the results merged. The lab has one shard and no replicas.

## Real-world analogy

An index at the back of a textbook is an inverted index. Instead of reading every page for "retry", you look up "retry" and get the page numbers. The back-of-book index is written by someone who decides which forms of a word to list together, which is the analyzer's job. Ranking is the difference: a page that mentions "retry" twenty times in a short chapter is more about retries than a page that mentions it twice in a long one.

## Practical example

The lab is `src/lib/inverted-index.ts` with tests in `tests/inverted-index.test.ts`.

**What was run.** The eight tests were run with Vitest and all passed: `npx vitest run tests/inverted-index.test.ts`. They cover the analyzer, the postings for a small corpus, a query with an unseen term returning nothing, a rare term outranking a common one, term frequency saturation, length normalisation, the `b = 0` tie, and the result limit.

**A corrected expectation.** The first version of the postings test expected document `a` to have term frequency 1 for "retry". The document says "Retry" and "retry", and the analyzer lowercases both, so the correct frequency is 2. The scorer was right and the test was wrong. The expectation was changed and the test passed.

**What was not run.** No Elasticsearch node was started. An attempt to download, extract and start Elasticsearch 9.5.0 in the sandbox was blocked by an automated safety check, and it was not retried by another route. That means the lab does not show Elasticsearch's own numbers, its analyzers, its shard behaviour or its query latency. The lesson's claims about Elasticsearch come from its reference documentation.

## Production-level code

The scorer walks each query term's posting list once, so cost follows the number of matching postings rather than the corpus size:

```ts
for (const term of new Set(tokenize(query))) {
  const list = index.postings.get(term);
  if (!list) continue;
  const weight = idf(index.docCount, list.size);
  for (const [docId, tf] of list) {
    const len = index.lengths.get(docId) ?? 0;
    const norm = k1 * (1 - b + (b * len) / (index.avgLength || 1));
    const part = (weight * tf * (k1 + 1)) / (tf + norm);
    scores.set(docId, (scores.get(docId) ?? 0) + part);
  }
}
```

A production system adds what this lab omits: sharding and replicas, index refresh and merge, filters that do not affect scoring, caching of frequent queries, and a reindex path for mapping changes. Ties are broken by document id so that results do not shuffle between identical requests.

## Trade-offs

- **Analysis strength versus precision.** Stemming matches "shoes" to "shoe" but can match unrelated words. Stronger analysis increases recall and can lower precision.
- **Index freshness versus cost.** Near-real-time refresh makes new documents searchable quickly but creates many small segments that must be merged.
- **Search engine versus database.** A search engine handles relevance and text analysis well but adds an index that must be kept in sync with the source of truth.
- **BM25 versus learned ranking.** BM25 is cheap, explainable and works without training data. A learned reranker can do better on tuned data at higher cost.

## Performance implications

Query cost depends on the length of the posting lists for the query terms. A very common term such as "the" has a huge list, which is why stopwords are removed and why frequent terms are costly. Scoring is per matching document, so a broad query on a large index does more work than a narrow one. Use a `limit` and paginate carefully: deep pagination forces every shard to rank its top results.

## Security considerations

A search index is a copy of the data. It needs the same access controls as the source: document-level or field-level security if users see different data, and tenant filters on every query. Avoid building queries by concatenating user input into query syntax. Treat the index as a store of personal data for retention and deletion purposes; deleting a record in the database does not remove it from the index unless the pipeline does so.

## Scalability considerations

Shards split the corpus so each node holds part of it, and replicas add read capacity and fault tolerance. The number of shards is fixed when an index is created, so plan for growth or use rollover. Reindexing is the main operational cost: a new analyzer or mapping means writing every document again. Use an alias that points at the live index, build the new index alongside, then switch the alias.

## Common mistakes

- Using different analyzers at index time and query time, so terms never match.
- Storing a field as `keyword` when it needs full-text search, or as `text` when it needs exact filters.
- Changing an analyzer and expecting old documents to change with it.
- Treating a search index as the source of truth.
- Paginating to page 10,000 with a deep `from` offset.
- Testing relevance with one query and declaring it good.

## Edge cases and failure scenarios

- **Empty or stopword-only query.** After analysis no terms remain, so the search returns nothing. Decide whether that is an error or an empty page.
- **Term unseen at index time.** Typos and new product names produce no postings. Fuzzy matching or a fallback to a broader query can help.
- **Very short documents.** Length normalisation can push a short document with a single match above a longer, more relevant one. Check the ranking on real examples.
- **Index lag.** A document written to the database may not be searchable for a short refresh interval. Users who search right after writing will not see it.
- **Partial shard failure.** A query can return results from the shards that answered, so totals may be incomplete. Check the response's shard status.

## Debugging and troubleshooting

When a term does not match, first analyse the text and the query with the same analyzer and compare the resulting terms. Elasticsearch exposes an analyze endpoint for this, and the lab's `tokenize` function is the same idea in miniature. When a ranking looks wrong, compute the BM25 contribution of each term for the top documents, as the scorer does, to see whether idf, term frequency or length dominates. For slow queries, check the number of shards and the posting list lengths of the query terms before changing anything else.

## Best practices

- Choose analysers per field, and use the same analysis at index and query time.
- Keep the source of truth in the database and make the index rebuildable from it.
- Use aliases for every index so reindexing can happen without downtime.
- Measure relevance with a fixed set of queries and expected results, and compare before and after each change.
- Apply access control to search results with the same rules as the source data.
- Log queries with zero results to find vocabulary gaps.

## Frequently asked questions

**Is BM25 the same as TF-IDF?** It is a refinement. BM25 adds term-frequency saturation and length normalisation with tunable parameters.

**Do I need Elasticsearch for search?** Not always. A database full-text index may be enough for small data. Use a search engine when ranking, analysis and scale are part of the product.

**Why did this lesson not run Elasticsearch?** The attempt to start a local node was blocked by an automated safety check in the sandbox and was not retried by other means. The lab covers the model, and the Elasticsearch claims rest on its documentation.

## Interview questions

The three questions above cover how relevance is computed, diagnosing a search that misses word forms, and when a search engine is worth its cost. Answer each with a concrete query example.

## Practical assignment

Add three documents to the test corpus that each contain "cache" a different number of times, two of them the same length. Predict the order of the three by hand from the BM25 formula with `k1 = 1.2` and `b = 0.75`, then write a test that checks the order. Explain in one paragraph why the top document's score is less than three times the single-occurrence document's score.

## Revision notes

- An inverted index maps each term to documents and frequencies; a query reads only its terms' postings.
- BM25 = idf × saturated term frequency × length normalisation. Defaults in Elasticsearch: k1 = 1.2, b = 0.75.
- The same analyzer must run at index time and query time.
- Changing an analyzer requires reindexing into a new index behind an alias.
- This lesson's Elasticsearch behaviour is from documentation. No cluster was run.

## Further reading

Start with Elasticsearch's similarity page for the BM25 options, then its text analysis page for analyzers. The Wikipedia article on Okapi BM25 gives the formula in full. Read the lab's `search` function next to the formula to check each term.
