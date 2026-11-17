# AI use rules (strict)

Goal: spend fewer tokens **without** lowering the quality of the exam, the answers or the marking. When the two clash, quality wins.

## The rules

1. **One door.** Every text-model call goes through `generate()` in `src/lib/ai.ts`. `npm test` fails if any other file calls `generateContent`. Live voice connections exist only in `src/lib/live-client.ts` and `src/components/voice-sampler.tsx`.
2. **One table decides** the model and thinking level per task (`modelFor`, `thinkingFor` in `src/lib/ai.ts`). No small output caps: the limit includes thinking tokens, so a low cap truncates answers and is still billed. Lower the thinking level instead.
3. **No quality-affecting change without a passing test.** Changing a model, a thinking level or an exam prompt needs `scripts/eval-marking.mjs` to pass first, and the result written down. Exam tasks (marking, exam web facts, reference packs) stay on the strong model until then.
4. **Cheap first, strong on failure.** Use the cheap model where a mistake is cheap (VOYAGE). Retry at most once, with a reason, except Google's temporary "high demand" (503): then wait and go round the keys again, same model, up to 3 rounds, and only while time is left (`deadline` in `generate()`, default 2 minutes). Never switch to a different model to get past an overload: that changes marking quality (rule 3). Never resend the whole thing for a failure that is in one part.
5. **Save work as it is done.** Marking saves each question's result the moment it exists; a crash or timeout resumes instead of paying again. A marking request starts no new question after 45 seconds and answers "partial"; the page asks again until all are done.
6. **Respect the limits.** Parallel marking calls are capped (`SCORING_CONCURRENCY`, default 2 for the 5-per-minute free tier). When Google says "retry in N seconds", that key is skipped for N seconds.
7. **Live voice.** Keep the examiner's instructions and tool answers short. Never two sessions at once (`ConnGuard`). Resume instead of restarting. A hidden or locked screen closes the connection after 45 s and resumes on return.
8. **Cache only facts**, in the database, never in memory only. Never cache candidate answers or scores.
9. **VOYAGE calls run only when a person presses a button.** No background loops.
10. **Count per project, not per key.** Keys in one Google project share one quota. Keep a reserve for marking.
11. **Never trade away:** the number and quality of questions, the rubric, the exact-quote check on evidence, how candidate answers are used, the examiner's instructions.

## Where the tokens go (measured 16 Nov 2026)

- Live voice: instructions 1,334 tokens, tools 333. Audio is 32 tokens per second (Google's token guide).
- Marking, per question: about 2.7K tokens in for a small case; up to 4.4K for the study excerpts alone.
- Thinking on the strong model (medium): 920 to 1,317 tokens against 300 to 600 for the visible answer. Low thinking: 311 to 639.
- The free tier on the strong model is 20 requests a day per project, so requests, not tokens, are the tight limit.

## Measuring

Every call writes a row to `ai_usage` (task, model, key, tokens in / cached / thinking / out, time, errors). The browser reports the live voice's usage when an exam ends.

```bash
node scripts/ai-usage.mjs        # last 7 days, by day, task and model
```

## Changing the thinking level (rule 3)

1. Add test answers to `scripts/eval-cases.json` (rules say at least 15, including subtle safety mistakes).
2. Run `node scripts/eval-marking.mjs --settings=default,low --repeats=5` and read the table.
3. Pass marks: every planted safety mistake flagged in every run; average score within 0.3 of the baseline; quote validity not lower.
4. Only then set `AI_THINKING_EXAM_SCORE_QUESTION=low` in Vercel and redeploy. Write the result below.

Test log: _none yet. The first small run (4 answers, 1 run each) cut thinking tokens by half to two thirds but was too noisy to decide._

## Settings you can change in Vercel (no code)

| Variable | Default | Meaning |
|---|---|---|
| `GEMINI_EXAM_TEXT_MODEL` | `gemini-3.6-flash` | model for marking, exam web facts, reference packs |
| `GEMINI_TEXT_MODEL` | (set in Vercel) | model for VOYAGE tasks |
| `AI_THINKING_<TASK>` | model default | `minimal`, `low`, `medium` or `high` for one task, e.g. `AI_THINKING_EXAM_SCORE_QUESTION` |
| `SCORING_CONCURRENCY` | `2` | marking calls at once |
