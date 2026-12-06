# Chief Mate F2 mock viva

Voice mock oral exam for the Merchant Navy Chief Mate (India) Function 2 exam. Private, single user.
Next.js on Vercel, Neon Postgres, Gemini Live voice. Full requirement list and test status: `REQUIREMENTS.md`.

## Settings (never committed)
Copy `.env.example` to `.env.local` and fill it in. On Vercel the same names go under Project Settings > Environment Variables.
- `DATABASE_URL` Neon connection string
- `AUTH_SECRET` a long random string (signs the VOYAGE unlock cookie; the viva has no login)
- `GEMINI_API_KEY_1..5` tried in order (keys from the same Google project share one quota; use a different project for each)
- AI use is governed by [AI_RULES.md](AI_RULES.md) (one door for model calls, per-task models, usage log). Optional: `GEMINI_MODEL` (default `gemini-3.8-flash`), `AI_THINKING_<TASK>`, `SCORING_CONCURRENCY`, `SCORE_GROUP`
- `TAVILY_API_KEY`, `EXA_API_KEY`, `TINYFISH_API_KEY`, `SERPER_API_KEY`, `SERPAPI_API_KEY` web-search backups, all optional

## Commands
- `npm run dev` run locally
- `npm run db:setup` create tables, load syllabus, rubric, examiner profiles (safe to re-run)
- `npm run db:material` load the extracted study text (needs `materials/`, kept off GitHub)
- `npm run db:questions` re-read the question banks and reload them
- `npm test` mastery rule tests

Editable settings live in `data/config.mjs` (profiles, rubric, mastery rules, rude-tone chance) and `data/tagging.mjs` (topic tagging rules).
