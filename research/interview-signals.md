# Interview signals (researched December 2026)

Source: WebSearch on 2026-12-17. Firecrawl was out of credits, so these come from search snippets only.
Caveat: almost all of these are blog and prep-site listicles, not company-reported data. Treat them as
directional. Before this platform says "companies ask X", a primary source is needed (Glassdoor, Blind, or
company engineering blogs). No company-specific claim below is verified.

## Cross-cutting signals

| Signal | What interviewers test | Sources |
|---|---|---|
| Runtime behaviour over definitions | Why something happens (proxies, pool exhaustion, memory visibility), not what the annotation is called | [Spring Boot 2026 guide](https://devrimozcay.medium.com/50-spring-boot-interview-questions-for-senior-developers-in-2026-59f367d0b21e), [Java/Spring 40+ real questions](https://medium.com/@meet2sudhakar/java-spring-boot-interview-40-real-questions-on-migration-transactions-saga-pattern-91fe61bd6fcb) |
| At-least-once delivery | Idempotency keys and event IDs on every side-effecting handler | [Node.js 2026 interview guide](https://www.golinuxcloud.com/node-js-developer-interview-questions/), [Node.js backend guide](https://easyinterview.me/blogs/the-interview-questions-that-matter/complete-nodejs-backend-developer-interview-guide) |
| Diagnosing a symptom | "Retrieval recall is 90% but answers are bad, what do you check?" | [LLM and AI engineer 50 questions](https://letsdatascience.com/blog/50-llm-and-ai-engineer-interview-questions-for-2026) |

## By area

### Node.js and NestJS
- Event loop beyond "Node is single-threaded": libuv phases, microtask queue, nextTick vs setImmediate vs setTimeout(fn, 0).
- Making a payment-creating endpoint idempotent.
- NestJS transports (TCP, Redis, NATS, RabbitMQ, Kafka, gRPC) and @MessagePattern vs @EventPattern.
- Sources: [NestJS interview questions (Dev Encyclopedia)](https://devencyclopedia.com/blog/nestjs-interview-questions), [Top 20 NestJS interview questions](https://www.hirist.tech/blog/top-20-nestjs-interview-questions-and-answers/), [Node.js senior playbook 2026](https://www.hirenodejs.com/blog/nodejs-senior-interview-questions-2026)
- Webhook delivery service: queue, idempotency keys, exponential backoff, dead-letter queues, HMAC-SHA256 signatures, per-tenant rate limiting. Source: [Node.js 2026 interview guide](https://www.golinuxcloud.com/node-js-developer-interview-questions/)

### Java and Spring Boot
- Self-invocation skips the transactional proxy. Rollback rules for checked vs unchecked exceptions.
- Remote calls inside a transaction hold a DB connection and can exhaust the pool.
- Propagation (REQUIRED, REQUIRES_NEW, NESTED, MANDATORY, SUPPORTS), sagas and the transactional outbox.
- HashMap and ConcurrentHashMap internals, synchronized vs ReentrantLock, happens-before and volatile.
- GC: G1 vs ZGC, three kinds of OutOfMemoryError, heap dumps.
- Virtual threads and deadlock diagnosis.
- Sources: [Spring Boot 35 questions for senior engineers](https://medium.com/javarevisited/spring-boot-interview-questions-and-answers-35-questions-senior-java-developers-should-know-8dce653619c0), [Java interview questions 2026 guide](https://techscreen.app/articles/java-interview-questions-2026), [Java developer interview questions 2026](https://interviewplan.ai/interview-questions/java-developer)

### React Native
- New Architecture: JSI, Fabric, TurboModules, Codegen, Bridgeless mode, and the React Native version where it became default. Sources disagree on that version, so check the official docs before stating it.
- Hermes: why it helps (startup, memory, bytecode) and how to confirm which engine is running.
- List performance (FlatList vs FlashList, windowSize, maxToRenderPerBatch, getItemLayout), memoization, Reanimated on the UI thread.
- Separating JS-thread from UI-thread problems. Profile in release builds.
- Sources: [React Native 80 questions (MentorCruise)](https://mentorcruise.com/questions/reactnative/), [React Native 160+ questions (FrontendLead)](https://frontendlead.com/blog/react-native-interview-questions), [React Native developer scenario-based questions (DEV)](https://dev.to/prabhasg56/react-native-developer-interview-questions-answers-real-scenario-based-questions-14ko)

### System design
- Most common prompts across 2026 lists: URL shortener, chat/messaging, news feed, notification system, rate limiter, search autocomplete, file storage with sync, e-commerce platform.
- Concept checklist: load balancing, caching, sharding, replication, CAP and consistency, queues, rate limiting, idempotency.
- AI-era prompts appear: LLM serving layer, batch inference API for a GPU cluster.
- Sources: [Top 50 system design questions (2026)](https://systemdesignsimulator.org/top-50-system-design-questions), [System design interview guide 2026](https://www.designgurus.io/blog/complete-guide-sys-design), [Top 30 system design questions 2026](https://gitgood.dev/blog/top-30-system-design-interview-questions-2026)
- Company-specific claims in these lists are unverified: one list says Meta frequently asks about News Feed, Instagram, WhatsApp, Messenger and ad delivery. Another lists payment gateways, idempotency and webhook delivery as Stripe-style prompts. Use these as practice themes, not as confirmed company questions.

### AI engineering
- RAG is the most heavily tested area. Expect chunking, hybrid search, reranking, and evaluation split into retrieval metrics, grounding/faithfulness and answer quality.
- MCP vs function calling (protocol vs one model calling tools; n+m vs n×m integrations), MCP auth and audit, name collisions across servers.
- Agents: tool calling, memory, planner/executor, multi-agent coordination, LLM-as-judge for non-deterministic output.
- Fine-tuning vs RAG: fine-tune for style and format, RAG for knowledge that changes or is proprietary.
- Sources: [LLM and AI engineer 50 questions](https://letsdatascience.com/blog/50-llm-and-ai-engineer-interview-questions-for-2026), [AI engineering interview questions 2026: RAG, LLMs and agents](https://technovids.com/ai-engineering-interview-questions), [50 agentic AI interview questions 2026](https://agentswarms.fyi/blog/agentic-ai-interview-questions-2026), [GitHub: AI engineering interview questions](https://github.com/amitshekhariitbhu/ai-engineering-interview-questions)

## What this changes in the plan
- Every lesson gets a "Interview signals" block that cites the source type (blog, not company data).
- The interview bank is tagged `signal_source: blog | company-reported | official`. Only `official` or `company-reported` may say "asked at".
- Real-world scenarios should be drawn from the failure modes above (double processing, pool exhaustion, self-invocation, idempotency, RAG access control) since those recur across sources.

## Gaps not yet researched
- Company-reported data (Glassdoor, Blind, company interview pages). Not checked yet.
- Hindi video and English video resources, plus official docs links for every lesson. Not checked yet, because they need the verification pass that Firecrawl would have supported.
