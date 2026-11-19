# AI use rules (strict)

Goal: spend fewer tokens **without** lowering the quality of the exam, the answers or the marking. When the two clash, quality wins.

## The rules

1. **One door.** Every text-model call goes through `generate()` in `src/lib/ai.ts`. `npm test` fails if any other file calls `generateContent`. Live voice connections exist only in `src/lib/live-client.ts` and `src/components/voice-sampler.tsx`.
2. **One table decides** the model and thinking level per task (`modelFor`, `thinkingFor` in `src/lib/ai.ts`). No small output caps: the limit includes thinking tokens, so a low cap truncates answers and is still billed. Lower the thinking level instead.
3. **No quality-affecting change without a passing test.** Changing a model, a thinking level or an exam prompt needs `scripts/eval-marking.mjs` to pass first, and the result written down. All text work uses Gemini 3.8 Flash; Gemini 3.6 Flash (`GEMINI_FALLBACK_MODEL`, empty = off) answers only when 3.8 is overloaded or out of allowance on every key, and the AI usage log shows the model of every call (the owner's decision, 19 Nov 2026). The reference-pack prompt (`src/lib/pack-prompt.ts`) is covered by the same rule: change it only after writing real packs for the known questions WITHOUT saving them and running `checkPack` (`src/lib/pack-rules.ts`) on each: no known-bad pack may pass the checks, and each good pack must pass or be flagged with a stated reason. The quote version (every item carries a quote verified by string match) is OFF by default (`PACK_QUOTES=1` turns it on) until it has passed this test; with it off the prompt and the stored pack shape are exactly as before (tests prove it). Automatic approval (`AUTO_APPROVE_PACKS=1`, which also needs `PACK_QUOTES=1`) is a further step: it may be turned on only after the same test has passed, and it approves only a pack with no flag at all (`src/lib/pack-approval.ts`). Grouping questions into one marking request (`SCORE_GROUP`) counts as a quality change: it needs `node scripts/eval-marking.mjs --settings=g1,g3` to pass first.
4. **Never hammer a busy model.** Google counts every request it receives toward the day, even a failed one. When the model says "overloaded" (503/504), `generate()` makes that one attempt, stores a pause in the database (`ai_state`: 2, 4, 8, then 15 minutes, shared by every server instance) and sends nothing until it ends. It throws `AiWait` with the time to try again; marking waits, everything else shows the message. A 429 blocks only that key until Google's retry time. Never switch to a different model to get past an overload: that changes marking quality (rule 3).
5. **Save work as it is done.** Marking saves each question's result the moment it exists; a crash, a timeout or a wait for Google resumes instead of paying again. A marking request starts no new question after 45 seconds and answers "partial"; when Google is busy it answers "waiting" with the next try time. The open report page keeps asking, shows each finished question, and can wait hours.
6. **Respect the limits.** Marking sends one request at a time (`SCORING_CONCURRENCY`, default 1). When Google says "retry in N seconds", that key is skipped for N seconds, across all server instances. Keys with the fewest requests today are tried first.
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

Every call writes a row to `ai_usage` (task, model, key, tokens in / cached / thinking / out, time, errors). The **AI usage** section at the top of the Sessions page (closed until clicked) shows it: this Google day's requests by purpose, outcome and key, the current pause and key blocks, and the request log. Every request is exactly one purpose and one outcome (`src/lib/ai-usage.ts`), and the `note` column says in plain words what a pause or block did. Requests made outside the app (scripts, AI Studio) share the allowance but are not logged. Section 4 of the same panel covers the search and data services (Tavily, Exa, TinyFish, Serper, SerpApi, Hunter): each attempt is logged in `search_usage`, the balance is read from the service's own account endpoint where it has one (Exa and TinyFish do not), and `src/lib/service-usage.ts` flags Watch (under 20% left) or Action needed (under 10%, empty, key rejected, or three refusals in a row). A flag also shows on the closed bar. The browser reports the live voice's usage when an exam ends.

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
| `GEMINI_MODEL` | `gemini-3.8-flash` | the one model for all text work. The old `GEMINI_TEXT_MODEL` and `GEMINI_EXAM_TEXT_MODEL` are ignored on purpose |
| `AI_THINKING_<TASK>` | model default (medium) | `low`, `medium` or `high` for one task, e.g. `AI_THINKING_EXAM_SCORE_QUESTION` (3.8 Flash rejects `minimal`) |
| `SCORING_CONCURRENCY` | `1` | marking requests at once |
| `SCORE_GROUP` | `1` | questions per marking request. Raise only after the group test passes (rule 3) |
| `WEB_GROUNDING` | unset | set only on paid keys: lets the model search Google itself. Off by default because free keys cannot use it and every try cost an allowance request |

## Keys, the paid key and the fallback (19 Nov 2026)

`GEMINI_API_KEY_1..5` are free keys (separate projects). `GEMINI_API_KEY_0` is the paid key; it is always tried after the free keys and shows as "Key 6 (paid)". `generate()` tries four lanes in order: 3.8 on the free keys, 3.8 on the paid key, 3.6 on the free keys, 3.6 on the paid key. Each lane keeps its own pause in `ai_state` (`pause:<model>` for free, `pause:<model>:paid`), so an overloaded free tier never stops the paid key, and a paused lane is skipped without sending anything. While a later lane could still answer, one attempt waits at most 45 s. Checked with a fake Google (order, pauses, blocks, a missing fallback model); not yet seen on a real overload.
