---
id: S045
title: "A policy assistant gives a confident answer that the documents do not support"
difficulty: advanced
module: genai-agents
scale_assumptions: "Hypothetical: an internal assistant answering HR policy questions for 5,000 employees; about 10 percent of questions are not covered by any document; a wrong answer on leave entitlement creates real disputes. Numbers are for this exercise."
status: drafted
---

## Problem

An employee asks about parental leave in a country the company has no policy for. The assistant answers with a specific number of weeks, citing nothing relevant. HR receives a complaint when the employee relies on it.

## Constraints

- The assistant must say when the sources do not answer.
- Answers that are cited must be checkable.
- Quality must be measured, not assumed.

## Naive approach

Retrieve the top chunks and ask the model to answer the question.

## Why it fails

Retrieval always returns something: the nearest chunks, even if none is relevant. The model is trained to be helpful and fills the gap from general knowledge, and the prompt did not forbid it strongly enough or check the result.

## Possible solutions

1. **Relevance threshold.** If the best retrieved score is below a tuned threshold, the assistant answers "not covered" and suggests a contact, without calling the model.
2. **Grounding instruction and citation check.** The prompt requires citations; code verifies each cited chunk exists in the retrieved set and that the answer does not claim facts absent from it (a faithfulness check).
3. **Evaluation set** with unanswerable questions, measuring how often the assistant refuses correctly.

Use all three. The threshold catches clear gaps, the citation check catches fabricated support, and the evaluation set shows whether either works. Lesson L023 covers the retrieval side.

## Recommended architecture

- Retrieval with scores; threshold tuned on the evaluation set.
- Model call only above the threshold.
- Answers logged with retrieved IDs and scores for review by HR.

## Execution flow

1. Question about parental leave in a new country arrives. The best score is below the threshold.
2. The assistant returns "This is not covered by the current policies. Contact HR at ...", with no model call.
3. A covered question passes the threshold, the model answers with citations, and the code verifies them.

## Trade-offs

- A strict threshold refuses some answerable questions; measure that cost too.
- A faithfulness check adds a second model call or a rule-based check.

## Edge cases

- **Question covered only partly**: answer the covered part and say what is missing.
- **Outdated policy document**: the answer must show the document's effective date.

## Failure recovery

- A reported wrong answer is added to the evaluation set and the threshold or prompt is reviewed.

## Testing strategy

- An evaluation set of 100 questions: 80 covered, 20 not covered. Track false answers on the 20 and missed answers on the 80.
- Assert every citation in an answer belongs to the retrieved set for that request.

## Interview cross-questions

1. Why does retrieval always return results? (Answer: nearest-neighbour search returns the top k regardless of how close they are.)
2. How do you measure hallucination? (Answer: checking each claim against the cited text, on a labelled set.)
3. Why not fine-tune on the policies? (Answer: policies change; retrieval with dated documents is easier to keep current and to cite.)
