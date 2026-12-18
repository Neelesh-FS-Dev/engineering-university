---
id: L029
slug: interview-preparation-for-backend-and-agent-roles
module: agentic-engineering
order: 2
day: 30
title: "Interview preparation: answering backend and agent questions with evidence"
summary: "How to turn the course's lessons into interview answers: a structure for explaining trade-offs, a question bank that maps each topic to a lesson, a way to talk about labs honestly (what ran, what did not), and a mock-interview routine with a grading rubric. This lesson has no lab. Its questions were written by the author for practice and are not reported from any company's interviews."
difficulty: intermediate
prerequisites: [L025, L024]
tags: [interview, preparation, trade-offs, mock-interview, system-design, agents, communication, rubric]
related: [L022, L028, L023, L026]
status: drafted
quiz:
  - question: "When answering an interview question about a lab you built, what is the most credible thing to say about what was tested?"
    options:
      - "That it works in production."
      - "What was run, with the result, and what was not run, with the reason."
      - "That it is well tested, without naming the tests."
      - "Nothing, since the interviewer will not ask."
    answer: 1
    explanation: "Interviewers probe evidence. Stating the exact checks, their results and the gaps shows judgement. Claiming production readiness for something that only ran locally is the fastest way to lose credibility."
  - question: "What structure keeps a trade-off answer focused?"
    options:
      - "Listing every technology you know."
      - "State the constraint, name the options, pick one with a reason, and say what you would give up and how you would detect it going wrong."
      - "Answer with a question and wait."
      - "Start with the history of the technology."
    answer: 1
    explanation: "A trade-off answer is a decision with its cost. Stating the constraint first tells the interviewer what matters, and naming the cost shows you know the decision is not free."
  - question: "In a mock interview, what should the person grading the answer check first?"
    options:
      - "Whether the candidate used the word microservice."
      - "Whether the answer addresses the question asked, states assumptions and names a measurable outcome."
      - "The length of the answer, in words."
      - "Whether the candidate sounded confident."
    answer: 1
    explanation: "A rubric that checks relevance, assumptions and measurable outcomes catches vague answers. Length and confidence are poor proxies for understanding."
interview:
  - question: "Walk me through how you would decide between a relational database and a document store for a new service."
    level: intermediate
    answer: "I start from the access patterns: which queries run, how often, and whether they need joins, transactions or range scans. A relational store is the default when data is relational and consistency across rows matters. A document store fits when each aggregate is read and written as a whole and the schema varies. I also weigh operational familiarity and the team's experience. I would name what I give up with each choice and how I would notice if it was wrong."
    signal_source: author
    follow_ups:
      - "What would make you change your mind after launch?"
      - "How would you test the access patterns before committing?"
  - question: "Tell me about a time you tested a claim before trusting it. What did you run, and what did you leave untested?"
    level: intermediate
    answer: "I would describe one real check: the command, the result, and the decision it changed. For example, a load test that showed a retry policy hid a 20 percent failure rate at the attempt level while the outcome was fine. Then I would name what I did not test, such as production traffic patterns, and say what would settle it. Stating the gap is part of the answer, not a weakness."
    signal_source: author
    follow_ups:
      - "How did you decide what to test first?"
      - "What would you test next if you had a week?"
  - question: "Design a support assistant that answers questions from internal documents. What could go wrong, and how do you test it?"
    level: senior
    answer: "I would separate retrieval from generation, index documents with access metadata, and filter results by the user's permissions before any text reaches the model. Failure modes include a retrieval miss, a stale document, a permission leak through a cached answer, and a prompt injection in a retrieved document. I would evaluate with a fixed question set that has expected sources, check that unauthorised documents never appear, and log which sources each answer used so a wrong answer can be traced."
    signal_source: author
    follow_ups:
      - "How would you handle a question the documents cannot answer?"
      - "Where would you put the approval step if the assistant could take actions?"
  - question: "How would you explain the cost and risk of retries to a product manager who asks why the checkout still fails sometimes?"
    level: senior
    answer: "I would say that every attempt that fails and is retried is a request that also costs time and load, and that retries are only useful for failures that are likely to clear. I would show the final failure rate as the number the customer feels, and the attempt rate as the cost. Then I would describe the trade-off in plain words: retries reduce visible failures but add load during an outage, so we cap them and back off. I would avoid jargon and give one number they can act on."
    signal_source: author
    follow_ups:
      - "What would you put on a dashboard for this?"
      - "What would make you stop retrying entirely?"
references:
  - title: "Service Level Objectives"
    source: "Google SRE Book"
    url: "https://sre.google/sre-book/service-level-objectives/"
    type: book
    difficulty: beginner
    language: en
    why: "Gives the vocabulary of SLIs, SLOs and error budgets that most reliability questions use."
  - title: "Practical Test Pyramid"
    source: "Martin Fowler"
    url: "https://martinfowler.com/articles/practical-test-pyramid.html"
    type: article
    difficulty: beginner
    language: en
    why: "A short, widely cited framing for how to talk about test strategy in an interview."
  - title: "Principles of Chaos Engineering"
    source: "principlesofchaos.org"
    url: "https://principlesofchaos.org/"
    type: article
    difficulty: intermediate
    language: en
    why: "Gives a precise definition of a chaos experiment for questions about resilience testing."
  - title: "Model Context Protocol specification, 2025-06-18"
    source: "Model Context Protocol"
    url: "https://modelcontextprotocol.io/specification/2025-06-18"
    type: spec
    difficulty: advanced
    language: en
    why: "The primary source for questions about how tools are exposed to models and how annotations must be treated."
---

## What is it

This lesson is a method for interview preparation. It turns the course into answers that can be spoken in two to three minutes, each backed by something you ran or read. It covers four things: a structure for trade-off answers, a bank of practice questions mapped to lessons, a way to describe lab work honestly, and a mock-interview routine with a rubric to grade yourself or a partner.

## Why does it exist

Interviews for backend and agent roles test judgement under uncertainty. Most candidates know the terms. Fewer can explain why they chose one option, what they gave up, and how they would notice a mistake. Preparation that only memorises definitions leaves candidates unable to answer the follow-up, which is where most of the signal is.

## Prerequisites

Read [L025, agentic software engineering and Claude Code](agentic-engineering-and-claude-code.md) for the workflow and review habits this lesson assumes. Read [L024, AI agents, tool use and MCP](../genai-agents/agents-and-mcp-tool-use.md) for the agent-loop and approval material used in the questions below.

## How it works internally

An interview answer has a predictable shape:

1. **Restate the constraint.** Name what matters: latency, cost, correctness, team size, or risk. This is the part candidates skip most often.
2. **Name two or three options.** Keep them to real alternatives you could defend.
3. **Choose one and give the reason.** Tie the reason to the constraint.
4. **Name the cost.** State what you give up and what could go wrong.
5. **Say how you would know.** Name the metric, test or signal that would show the decision is failing.

This shape turns a recall question into a design discussion. It also gives the interviewer a place to probe, which is what they want.

## Step-by-step execution flow

To prepare, work through this sequence once a day for the final week:

1. Pick one question from the bank below.
2. Set a timer for two minutes and answer out loud, without notes.
3. Check the answer against the five-part shape above.
4. Note the follow-up you struggled with and read the lesson it maps to.
5. Redo the question in one minute, keeping only the constraint, the choice and the signal.

## Architecture

The preparation loop has three parts: a question bank that maps to lessons, a set of evidence from your own work or the labs, and a rubric for grading answers.

```
question bank  ─►  answer (2–3 min, out loud)  ─►  rubric
     │                                                │
     └── lesson to reread  ◄──────────────────────────┘
                 │
           evidence: command run + result + what was not run
```

## Real-world analogy

A pilot does not learn checklists by reading them once. They rehearse emergencies in a simulator and are graded on whether they follow the procedure under time pressure. Interview preparation is the same: the knowledge matters, but the performance under follow-up questions is what gets tested.

## Practical example

The question bank below maps each practice question to the lesson that holds its evidence. Each question has an answer in the interview section above, and the course's labs provide evidence for several of them.

| Topic | Question to practise | Lesson to reread | Evidence to cite |
|---|---|---|---|
| Observability | Why alert on burn rate rather than error count? | [L022](../cicd-observability/observability-metrics-logs-traces-and-slos.md) | promtool test results; burn-rate arithmetic |
| Load and chaos | How do you know a retry policy helps? | [L028](../cicd-observability/load-testing-and-chaos-experiments.md) | the three k6 runs and their thresholds |
| Agents | Where must approval live? | [L024](../genai-agents/agents-and-mcp-tool-use.md) | the two approval runs in the lab |
| Search | Why does BM25 penalise long documents? | [L026](../redis-caching/elasticsearch-inverted-index-and-bm25.md) | the length-normalisation tests |
| RAG | How do you keep a retrieval answer within permissions? | [L023](../genai-agents/rag-retrieval-augmented-generation.md) | the access-filter design |

For each row, you should be able to name the command you ran, the result, and what you did not run. The three k6 runs in L028 are a good example: one baseline, one with faults and no retries, and one with faults and retries. The point is not the numbers. It is that you can say which threshold failed, why the two failure rates differ, and what the local run cannot tell you.

## Production-level code

This lesson has no code to ship. For a mock-interview timer and rubric, a small script is enough:

```ts
type Grade = { relevant: boolean; statedConstraint: boolean; namedCost: boolean; namedSignal: boolean };

export function score(g: Grade): number {
  return [g.relevant, g.statedConstraint, g.namedCost, g.namedSignal].filter(Boolean).length;
}
```

A grade of 4 means the answer addressed the question, stated its constraint, named a cost, and said how the decision would be checked. Anything under 3 should be redone before moving on.

## Trade-offs

- **Breadth versus depth.** Covering every topic lightly leaves no evidence for follow-ups. Going deep on three topics with real evidence usually scores better.
- **Memorised answers versus improvised ones.** Memorised answers sound rehearsed and break under follow-up. Practise the structure, not the wording.
- **Lab evidence versus production stories.** Lab evidence is small and local but you can describe it exactly. Production stories are larger but you may not be able to share details. Use both, and label which is which.
- **Speed versus completeness.** Long answers show more knowledge and risk losing the question. Aim for a short answer, then offer to go deeper.

## Performance implications

For interviews, performance means answer time and clarity. A two-minute answer is usually enough for the first pass. Practise timed answers, since candidates tend to run long under pressure. For systems questions, state the numbers you would use before the design, such as requests per second or data size, because the answer depends on them.

## Security considerations

Do not share confidential details from current or former employers in interviews, and do not make up production incidents. A good way to answer is to describe the pattern and the reasoning, not the company's internal data. The security questions in the bank, such as permission leaks through retrieval, are about design and testing, which you can discuss openly.

## Scalability considerations

Preparation should scale with the time you have. For a week, pick two topics and answer five questions from each every day. For a month, cover the whole bank, then repeat the three weakest answers. Keep a single document of answers that you revisit rather than writing new ones each time.

## Common mistakes

- Answering a trade-off question with a list of tools and no reason.
- Claiming a lab was tested in production or at scale when it ran locally.
- Memorising answers word for word, then freezing when a follow-up changes the scenario.
- Skipping the cost of your choice.
- Using a number without saying where it came from.
- Practising only alone. Silent practice does not test speaking under pressure.

## Edge cases and failure scenarios

- **The question is about something you have not built.** Say what you know, name the part you have not done, and describe how you would find out. This is a stronger answer than a confident guess.
- **The interviewer disagrees with your choice.** Ask what constraint they would weigh differently. The conversation that follows is often the real assessment.
- **You blank on a term.** Describe the idea in plain words, then supply the term. This is common and recoverable.
- **The question has no single right answer.** Say that, then give your choice and its reasons. Interviewers ask open questions to see how you reason, not to check a fact.

## Debugging and troubleshooting

If answers feel weak, find the step that is missing. Usually it is the constraint at the start or the signal at the end. If follow-ups catch you out, your answer has no evidence behind it: go back to the lesson and find a command, result or diagram you can cite. If you run long, practise the one-minute version: constraint, choice, cost, signal, and nothing else.

## Best practices

- Practise out loud, with a timer.
- Use the five-part shape for every trade-off question.
- Cite evidence you can point to: a command, a result, a document.
- State what you did not test, and what would settle it.
- Practise with a partner who asks follow-ups you have not prepared.
- Keep a single answer document and revise it after each mock.

## Frequently asked questions

**Should I memorise the answers in this lesson?** No. The answers here are examples of structure and reasoning. Practise the shape and use your own examples.

**How many questions should I practise?** Enough to cover your strongest topics well. Ten answers you can defend beat thirty you cannot.

**Are these the questions a company will ask?** No. The questions were written by the author for practice. They are not reported from any company's interviews.

## Interview questions

The four questions above cover a database choice, testing a claim, designing a document assistant, and explaining retries to a non-engineer. Each has a follow-up. Practise the follow-ups as much as the answers.

## Practical assignment

Run a 45-minute mock interview with a partner, or alone with a recording. Use the four questions above and the rubric in the code example. Score each answer from 0 to 4. For any answer under 3, redo it in one minute and name the missing part. Then pick the lab from the table that best matches your weakest answer and rerun it, or read its tests, so that your next answer can cite a result you can check.

## Revision notes

- A trade-off answer has five parts: constraint, options, choice, cost, signal.
- Cite evidence as command, result and what was not run.
- Practise out loud, with a timer and a partner if possible.
- The questions here are the author's practice questions, not reported interview questions.
- Keep one answer document and revise it after each mock.

## Further reading

Read the SRE book's chapter on service level objectives for reliability vocabulary, Fowler's practical test pyramid for test strategy, and the chaos engineering principles for resilience questions. Read the MCP specification's tools section before any question about agents and tool exposure.
