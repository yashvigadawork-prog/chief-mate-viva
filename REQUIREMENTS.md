# Requirement checklist (Chief Mate F2 viva app)

Live site: https://chief-mate-viva.vercel.app (passcode in `.env.local`, line APP_PASSCODE)
Last updated: 14 Nov 2026 (second round: your 7 change requests).

Status words: **Tested** = actually run and checked. **Built, not tested** = code written, not run end to end. **Blocked** = cannot be done, reason given.
"Synthetic mic" = the test fed computer-generated speech into the browser instead of a real microphone. No real human microphone was used in any test.

## Important finding that changes one requirement
Google Search grounding (the free-tier version, built into Gemini) is **refused on all three of your keys, on every model** ("quota exceeded"), both inside the voice session and as a normal request. So the original design (Google Search inside the live session) cannot run on these keys. What was built instead: the examiner calls a `web_search` tool on the server. It tries Google grounding first (works by itself if your quota ever allows it), then a free Tavily key if one is added. With neither, the examiner is told to skip any point the material does not cover, and the report says "could not be assessed reliably". Nothing is guessed. Billing was not turned on.

## Infrastructure and rules
| ID | Requirement | Status | Note |
|---|---|---|---|
| R-01 | Next.js, Vercel, Tailwind, shadcn/ui, Framer Motion, Recharts | **Tested** | Deployed and running |
| R-02 | Neon Postgres stores everything | **Tested** | Project `chief-mate-viva`, Singapore |
| R-03 | 3 Gemini keys as fallback chain, never in the browser | Partly tested | All 3 keys verified working; keys are never sent to the browser. The switch from key 1 to 2 to 3 on a failure was **not** triggered in any test. Keys from one Google project share one quota |
| R-04 | Gemini Live voice, both ways, with transcripts | **Tested (synthetic mic)** | Candidate speech transcribed correctly, examiner voice streamed back |
| R-05 | Short-lived token; real keys and examiner instructions stay on the server | **Tested** | Token contains no instructions; checked locally and on the live site |
| R-06 | Search fallback with log, counter and warning | Partly tested | Tool, logging and counter work and now return real results. Warning level not tested at the threshold |
| R-07 | Private access (passcode) | **Tested** | Wrong passcode refused; pages locked without it |
| R-08 | Zero data hallucination | Partly tested | Unassessable questions are flagged, not scored (seen in a real run). Quote checking built, see R-44 |
| R-11 | AI use rules: every text-model call through one wrapper, one model and thinking level per task, token use logged, marking saved per question, marking calls limited to what the free tier allows, rules enforced by a test (see AI_RULES.md) | **Tested** (16 Nov, real models and database): models chosen per task, thinking override read, tokens logged, 45 tests pass | The marking test script exists and ran on 2 cases; it needs 15+ cases before any thinking or model change. Live voice token logging is untested until a real viva ends. The live site still uses the Lite model for VOYAGE and the strong model for exam tasks only after this is deployed |
| R-12 | Viva survives a phone lock: screen kept awake, audio and microphone restart on return, voice connection pauses after 45 s hidden and resumes, a reloaded page restores the saved transcript and carries on instead of restarting | **Not tested on a phone.** Code written, type-checked and covered by build only | Needs a real phone test: lock mid-answer, unlock; lock for over a minute; reload the page mid-exam |

## Look and feel
| ID | Requirement | Status |
|---|---|---|
| R-10 | Exam room: dark, quiet, no decoration | **Tested** (viewed) |
| R-11 | Minimal mode: indicator only | **Tested** (viewed live) |
| R-12 | Full mode: indicator, waveform, transcript, timer, topic tag | **Tested** (viewed live; waveform line drawn, not judged by ear) |
| R-13 | Display mode chosen before and remembered | Built, not tested (saved in the browser) |
| R-14 | Other screens: navy maritime look, wave dividers, compass icons | **Tested** (viewed) |
| R-15 | Real mobile and desktop layouts | **Tested** (home, report, dashboard viewed at both sizes) |
| R-16 | Exam animations (250 ms fade, gentle pulse, smooth waveform, steady timer) | Built; not measured. Seen working, no timing check |
| R-17 | Dashboard/report animations | Partly tested: score count-up and fade-in seen on the report. Chart line draw-in and badge colour change not seen with real data |
| R-18 | Contrast, labels, focus rings, reduced motion | Built; **not audited** |

## Examiner
| ID | Requirement | Status |
|---|---|---|
| R-20 | Adversarial personality in every profile | **Tested (one session on one profile)**: curt, impatient, dismissive of waffle |
| R-21 | 4 editable profiles, random, hidden | **Tested** (picked on the server; never sent to the browser). Only one profile was seen in action per run |
| R-22 | Consistent, remembers earlier answers | Built, not tested over a full session |
| R-23 | 1-3 follow-ups chosen live, aimed at the weakest point | **Tested** (follow-ups targeted the exact weak point; 2 questions only) |
| R-24 | Trick questions | Built, not tested |
| R-25 | Only ONE nudge per session, enforced in the database | **Tested** at the database (1st granted, 2nd refused). The examiner speaking it in a real session was not seen |
| R-26 | Real interruption of rambling | **Tested (synthetic mic)**: examiner spoke over a 96-second ramble at about 75 s. Limit: triggers on time (non-stop speech for 75 s, once per question), not on meaning |
| R-27 | Material first; search only if missing; never ungrounded | Partly tested (material used; search unavailable, so skipped points were flagged) |

## Session setup and question bank
| ID | Requirement | Status |
|---|---|---|
| R-30 | 25 min (6) or 45 min (12) | 25 min **tested**; 45 min built (12 questions), not run |
| R-31 | New/repeat ratio, default 70/30 | Built; with no history every question is new (shown on screen) |
| R-32 | Repeats only from Weak/Improving topics, weakest first | Built, **not tested** (needs scored history) |
| R-33 | Syllabus with original numbering | **Tested** (26 topics from your photos) |
| R-34 | Real questions kept in original wording with source | **Tested** (3,666 loaded from 2 PDFs and 18 photos; PDF questions parsed by rules, a few fragments or notes may be mixed in) |
| R-35 | Real vs syllabus-built questions marked | **Tested** (AI-written type exists in the data model; none stored) |
| R-36 | Every question tagged to a topic | Partly: 2,862 of 3,666 real questions tagged by keyword; 804 untagged and never asked |
| R-37 | Expected answer points per question | **Not implemented, on purpose**: nothing invented. Judged against retrieved study-material text |
| R-38 | Coverage gaps shown | **Tested** (Coverage page) |

## Scoring and mastery
| ID | Requirement | Status |
|---|---|---|
| R-40 | Tier 1: 3 categories per question, config-driven | Built; **no real question has been scored yet** (both test questions were unassessable, see finding) |
| R-41 | Tier 2: 5 categories incl. Examination readiness | **Tested** (all 5 scored with explanations and quotes) |
| R-42 | 1-5 bands, equal weights, no pass/fail | Equal-weight mean unit tested; no pass/fail anywhere |
| R-43 | Empty anchor-answers slot | **Tested** (table exists, empty) |
| R-44 | Explanations and word-for-word evidence quotes, checked against the transcript | **Tested for Tier 2** (quotes verified); Tier 1 path built, not seen with scores |
| R-45 | Unassessable questions flagged, not guessed | **Tested** (seen twice) |
| R-46 | Mastery rules incl. 10-session decay | **Tested** (12 unit tests). Not seen on real sessions |
| R-47 | Full history kept | Built, not seen with real data |

## Reports and dashboard
| ID | Requirement | Status |
|---|---|---|
| R-50 | Report: every question, follow-ups, full answers, topic, times asked before | **Tested** (real run) |
| R-51 | "Sourced from web — verify this yourself" flag | Built; shows only when a search returned something. Not seen (no search available) |
| R-52 | 5 session scores once, with explanations | **Tested** |
| R-53 | Overall summary and gaps | **Tested** (gaps section). Reinforced/newly Strong not seen |
| R-54 | Dashboard charts, topic list, sparklines, totals | Empty state **tested**; with real scores **not tested** |
| R-55 | Session history; interrupted sessions can be scored later | Built; scoring of an ended session **tested** |
| R-56 | Test data kept apart | **Tested** (test sessions flagged, excluded from dashboard, deleted after testing) |

## Reliability
| ID | Requirement | Status |
|---|---|---|
| R-60 | Transcript saved while talking, duplicate-safe | **Tested** |
| R-61 | Reconnect after a drop | Built, **not tested** |
| R-62 | Sessions beyond 15 minutes (compression on) | Built, **not tested** (longest test ran about 4 minutes) |
| R-63 | Ended or interrupted sessions can still be scored | **Tested** (ended). Closed-tab case not tested |
| R-64 | Deployed to Vercel, verified | **Tested**: login lock, pages, database, token and a live examiner loop on the live site. Not connected to GitHub (no GitHub tool on this computer) |

## Known weaknesses
- Marking takes 1-3 minutes per session. A 12-question session was not timed; the limit on Vercel is 5 minutes.
- Your study files do not define basics such as stowage factor, and have no IMSBC, ISGOTT, IMDG, SOLAS or MARPOL text. Without a search service, many questions will be "could not be assessed reliably".
- In the transcript, a long answer that gets interrupted can appear after the examiner's cut-in line.
- A real microphone, speakers and background noise have not been tested.

## Second round: your change requests
| ID | Request | Status |
|---|---|---|
| R-70 | Web search always on, with Tavily, Exa, TinyFish and Serper/SerpAPI as backups | **Tested.** All five keys (Tavily, Exa, TinyFish, Serper, SerpAPI) work with a real query and are set on Vercel. Chain run live: Google refused (quota), Tavily answered; with Tavily and Exa broken on purpose, TinyFish answered. Serper and SerpAPI work individually but were not reached in the chain test. Results are short snippets, not full pages |
| R-71 | Examiner sounds like an Indian man | Built: Indian-English persona and accent setting accepted by Gemini Live, voice chosen on the /voices page. **Accent not judged** (I cannot listen): 8 voices to choose from by ear. Default Charon until you choose |
| R-72 | Examiner becomes openly rude after rambling, wrong or partly right answers, about every second time | **Tested** (headless, text answers): the examiner called the random tone check after each weak answer and was rude about half the time ("That is not an answer. Let us move on."). Chance is set in data/config.mjs. Limits agreed with you: no swearing, no remarks about you personally, no hints |
| R-73 | Deploy through a GitHub repository | **Done**: private repo `yashvigadawork-prog/chief-mate-viva`, code pushed, Vercel project linked to it. First push-triggered deploy being checked |
| R-74 | Extract ALL information in the folder | Done as far as possible: PDFs by text, 550 picture pages and the scanned 303-page oil tanker file by OCR, 2 new gas and chemical tanker courses added, question photos by hand. 83 pages have nothing readable (pictures). See QUESTIONS_FOR_YASHVI.md |
| R-75 | Candidate-written answers kept as unverified hints only | Built (32 questions have them; passed to the examiner marked unverified; never used for scoring). The earlier parser had dropped about 330 real questions written with dashes; fixed |
| R-76 | List of things the app could not read or sort | Written: QUESTIONS_FOR_YASHVI.md and data/untagged-questions.txt |
| R-77 | Third round: drop side remarks, tag off-syllabus separately, add rules for vague ones | **Done and checked by sampling**: 148 remarks switched off (reviewable), 189 tagged Off-syllabus (new topic OFF, can be asked), 21 left unsorted. Spot checks found and fixed several mistakes (real questions wrongly dropped); more may remain |

## Human-led viva mode (added 14 Nov 2026)
Tested = run against the real database and, where marked, through the real screens in the browser. **No real microphone, no second physical device and no network between two places was used.** The browser runs used a stand-in microphone (computer-generated voice) and two tabs on one Mac.

| ID | Requirement | Status |
|---|---|---|
| H-01 | Entry, session setup (arrangement, length, new/repeat, names, audio retention) | **Tested** (screens + API) |
| H-02 | Owner (candidate) and examiner roles; candidate screen only gets candidate-safe data | **Tested**: candidate endpoint returns no pack/wording; page and endpoint refuse guests |
| H-03 | Recommendations from weak/improving/untested topics (same selection logic as AI mode); accept, replace, remove, add, reorder, regenerate | **Tested** (API; screens built and seen) |
| H-04 | Only approved packs can be used. Approval is by the owner, or automatic only when `AUTO_APPROVE_PACKS=1` and `PACK_QUOTES=1` AND no SERIOUS flag was raised (serious = sources too thin, fewer than 3 essential points, no model answer, an item whose quote is not in its cited source, a number not in its source, or a whole pack unrelated to the question) AND the owner has not already approved a version of that question. Minor flags (an item that leans only on a web result, one loosely related point) do not hold a pack back: it is approved as `approved_by='auto_minor'` and labelled. A seriously flagged pack stays a draft and the setup screen swaps that question for another automatically. Auto-approved packs are labelled and the owner can reject (un-approve) any pack before the viva starts. A guest never approves. Changed on the owner's decision (Step 5). | **Tested**: start refused until every question has an approved pack; unsourced drafts cannot be approved; only the owner PUT and the guarded automatic step set `approved`; the pure rule and a temporary-database check cover flagged, unchecked, rejected and owner-approved cases. **Not yet tested live**: the switches are off until the real-pack test passes |
| H-05 | Reference pack: wording, model answer, essential points, regulations/codes, technical details, common mistakes, prepared follow-ups, marking guidance, performance indicators | **Tested** with real drafts. Every item cites your study material or a web source; items without a valid source are removed. Quality of drafts is only as good as those sources |
| H-06 | Pack and wording frozen at session start; later edits do not change the record | **Tested**: report kept the original wording after the question was edited |
| H-07 | Examiner can show/hide the pack deliberately; **Cover** hides private material | **Tested in the browser**: with Cover on, pack words are absent from the page text and HTML, wording hidden, markers still work, Reveal restores |
| H-08 | Prepared follow-ups and "intelligent" follow-ups | **Partly.** Prepared and checklist-driven suggestions work (suggestions shrink as essential points are ticked: 3 → 2 in test). **AI-written follow-up ideas from the transcript are NOT built.** |
| H-09 | One-device arrangement | **Tested** (browser). Limit: with a guest examiner on a one-device setup the candidate cannot consent on that browser; the owner must be signed in there |
| H-10 | Two-device same room | Built; consent sync and state polling **tested between two tabs**. Not tested on two real devices |
| H-11 | Remote arrangement with in-app audio call | **Tested between two tabs**: call connected, both sides received audio, recording contained both voices mixed. Not tested across real networks; free setup has no relay server, strict networks may fail |
| H-12 | Guest examiner invitation: one link per viva, 24 h, first browser claims, separate 6-digit PIN, 5 wrong PINs lock, owner can revoke, guest limited to that viva | **Tested** (API and real pages) |
| H-13 | Recording with consent from both before it starts; pause/resume; status | **Tested** (consent gating, markers refused while paused, REC indicator). Recorder restart after a page reload built, not tested |
| H-14 | Manual markers: question begins, answer starts/ends, follow-up begins, next question | **Tested** (order enforced by the server, double taps cannot corrupt the record) |
| H-15 | Per-answer clips and full recording, playback, transcript beside them | **Tested**: 4 clips + 6-chunk full recording saved from a live browser run; byte-exact playback with Range. Limit: browsers cannot always jump inside the live full recording, so per-answer clips are the reliable way to jump |
| H-16 | Speaker identification: automatic assist + manual correction | **Tested**: speaker comes from your markers (not voice analysis); changing it is stored as manual and kept in a correction log. No voice-based diarisation |
| H-17 | Local transcription, correctable, original machine text kept | **Tested** (browser): stored clip transcribed on-device, flagged "machine-made, not verified"; edits and reviewed-ticks recorded |
| H-18 | Go/no-go: ≥90% words, 3 min in <90 s, no freeze, reasonable download | **Passed on a generated voice only**: 93.4% words (maritime terms like "heeling" and "righting arm" were misheard), 191 s transcribed in 11 s, longest page stall 2 ms, one-time download 199 MB. **Not proven on a real voice.** Use `/human/check` with your own recording |
| H-19 | Consent: before recording; AI separate; timestamps | **Tested** (both consents stored with time; AI consent stored with text hash) |
| H-20 | Audio in Neon; 90-day default, configurable; owner can delete; text record permanent | **Tested** (daily job deleted only the expired viva; manual delete keeps transcripts). Neon free tier is 0.5 GB: about 4 MB per 45-minute viva |
| H-21 | AI scoring optional, off by default, shows the exact anonymised text first, text only, never audio, needs a human-verified transcript | **Tested** with real Gemini: refused while off, refused without verified transcript, refused without consent or if the text differs, suggestions saved as pending |
| H-22 | Tier 1 (three categories, 1-5, human-entered, average) and Tier 2 (five categories, human-entered); AI estimates never count until confirmed; overrides with reasons | **Tested** |
| H-23 | Completion updates the same mastery system and dashboard once; a second attempt is refused | **Tested** (mastery moved, no double count, completed viva locked) |
| H-24 | Report: info, questions, follow-ups, transcripts, audio, scores, comments, AI vs final, packs, mastery change, Tier 2, summary | **Tested** (viewed) |
| H-25 | Dashboard filter (all / Human-led / AI) and comparison | **Tested** (filter showed charts and mastery for the human session; comparison card appears when both modes have data, not seen) |
| H-26 | Session history for human-led sessions | Built, seen in the list; not exercised with several sessions |
| H-27 | Reference-pack quality: model answers and follow-ups are AI-drafted from sources and approved by you | Process **tested**; you have approved no packs yet, so no real viva has been run |

## VOYAGE: Warren's Second Officer job search (added 14 Nov 2026)
Same Next.js app, same Vercel project, same Neon database (tables prefixed `voyage_`). Setup steps: `VOYAGE_SETUP.md`.

**15 Nov 2026 restructure:** VOYAGE now has three areas: Today, Companies (sortable Table / Board, Find more as a swipe-style review deck, one page per company with Fit, People and Outreach plus a single timeline) and Setup (checklist, profile, CV, preferences, Gmail, Hunter, password). The old Find, Contacts, Pipeline, Follow-ups, Log and Settings pages redirect to the right place. Fit comes only from Setup preferences. The restructure compiles and builds and the 14 unit tests pass, but the new screens were **not viewed or clicked through** after the restructure (the VOYAGE password already exists on the shared database, so I could not unlock it) and the earlier API regression run was not repeated. The rows below describe behaviour tested before the restructure.
"Tested" = run against the real database. "Pretend Gmail" = my own local stand-in for Google's Gmail API, used because no Google credentials exist yet. **Nothing here has touched a real Gmail or Hunter account.**

| ID | Requirement | Status |
|---|---|---|
| V-01 | Added to the existing app; exam logic, scoring, mastery, reports, dashboard and data untouched | **Tested**: exam table counts identical before/after every test run; exam pages still open with the app login only. Only shared code touched: a VOYAGE link in the nav |
| V-02 | Second, separate password gate on top of the app login | **Tested**: app login alone cannot open `/voyage` or its APIs; wrong password refused; 5 wrong attempts lock for 15 min; password stored only as a salted scrypt hash; created by Warren on first use (whoever opens VOYAGE first after the app login sets it) |
| V-03 | Fixed profile (supplied facts only), editable extras, nothing invented | **Tested**: drafts carry only the supplied facts; name stays a placeholder until Warren fills it in |
| V-04 | One CV slot: upload, replace, unchanged file, same CV on every email, version recorded per sent email, send blocked without CV | **Tested** (download byte-identical; replace makes a new version; old version kept; sent record keeps CV version and fingerprint; send refused without CV) |
| V-05 | Preferences: salary, currency, contract, leave, area, vessel age, avoid lists; nothing preset | **Tested** |
| V-06 | Changing a preference re-checks ALL companies, names the failing requirement, never deletes, manual override, history kept | **Tested** (18 of 18 re-checked; reasons shown; override works; every change in history). Limit: a company only "meets/fails" when its facts (pay, fleet age, etc.) are known; otherwise "cannot currently be verified" |
| V-07 | Starting tiers as supplied; deprioritised companies kept and reachable; fresh database | **Tested** (5/5/2 tiers; 4 deprioritised, accessible; "Anglo-Eastern (past contracts)" is its own deprioritised entry). Tiers are Warren's starting classes, not verified rankings |
| V-08 | FIND MORE COMPANIES: on demand only, no schedule, dedupe, sources, nothing added silently | **Tested live**: 12 sourced candidates per press, none duplicated, added only by a click. The 20-50 a week target is not measured; each press gives roughly 10-15 |
| V-09 | Research on four criteria with evidence type and sources; AI tier recommendation kept apart from Warren's tier; provisional when thin | **Tested live** on one company. Result was honest: stability evidence found, pay and safety "none", tier "insufficient". Search returns short snippets, not full pages, so most companies will come back provisional or insufficient until Warren adds facts |
| V-10 | Manual add, duplicate prevention | **Tested** (a differently spelled duplicate was refused) |
| V-11 | Contact finding: LinkedIn (manual only), company website, Hunter, guessed emails last resort and labelled | LinkedIn **tested** (draft + search link; no send/scrape code exists). Website search **tested live** (5 published addresses found, labelled "reported"). **Hunter: built, NOT tested** (no keys). Guessed address **tested**: stored as GUESSED, cannot be sent until Warren confirms it |
| V-12 | Hunter usage and quota tracking, fallback when exhausted, no silent paid plans | Built. Hunter shows its real balance when a key exists. Not tested with real keys. Apollo was removed (its APIs are paid-plan only) |
| V-13 | LinkedIn drafts 2-3 lines, personalised, never automated, mark-as-sent record | **Tested** (281 characters, uses only sourced facts) |
| V-14 | Email and LinkedIn messages come from templates Warren edits in Setup (first email, follow-up 1, follow-up 2, quarterly, LinkedIn). Code fills only {Name} (first name, or "Crewing Team"), {Company} and {Anglo-Eastern} ("your company" when writing to Anglo-Eastern). The first email also gets one AI-written {Company line}, based on one sourced research fact whose source is shown; with no usable fact it says he would value the opportunity to grow with the company. Send is blocked while a {placeholder} is left. Checker flags generic greetings, stock phrases, long emails | **Tested** (16 Nov, dev server, real research, nothing sent): Anglo-Eastern and Fleet Management first emails, follow-up 1 and LinkedIn note filled correctly; company line source matched its sentence after a fix (the model's fact number was unreliable, so it now copies the fact text and the code checks it). 14 unit tests. The Setup editor and composer were viewed on phone and desktop. Saving an edited template and a real send of the new wording are **not tested** |
| V-15 | Gmail via Google OAuth, send with CV, appears in Sent, tokens secured, reconnect and disconnect | **Built, NOT tested against Google.** Needs Google credentials (VOYAGE_SETUP.md). Tested against the pretend Gmail: exact CV bytes attached, Warren's edited wording sent, follow-ups on the same thread, tokens encrypted at rest, disconnect clears them. Google "Testing" mode ends the sign-in every 7 days unless the app is published |
| V-16 | No email sent without explicit action | **Tested**: send needs a confirmation flag, a recipient, a CV and a connected Gmail; there is no batch send and no scheduled job |
| V-17 | Reply detection on open + manual refresh using Gmail history; match to the right thread; flag uncertain ones | **Tested against the pretend Gmail only**: matched a reply, flagged an "out of office" and a new-thread mail from the contact for review, ignored unrelated mail and own sent copies, no duplicates on re-sync |
| V-18 | Follow-up cadence Day 7 / Day 21 / quarterly, checked when VOYAGE opens, never auto-sent | **Tested** with dated test records (day 6 none, day 8 first, day 22 second, auto-move to Quarterly re-touch with history marked "auto", re-touch at ~90 days, stopped and replied companies skipped) |
| V-19 | Nine statuses, any-to-any manual change, full history | **Tested** (New to Interview directly; history keeps old/new/source/notes) |
| V-20 | Phone/WhatsApp/interview/note recorded by hand | **Tested** |
| V-21 | Voyage look: ports on a route, status colours, ship, badges, Captain's Log, own identity | Route map, colours, ship, badges, log **viewed** (phone-sized pane); badges and log entries come only from real events (**tested**). New Today/Companies/Setup screens not yet viewed; desktop-width layout not viewed; badge unlock animation not watched |
| V-22 | Data in the same Neon DB, no paid service introduced | **Tested** |
| V-23 | Locations to avoid (e.g. the Gulf) as a preference | Built: flags a company when its recorded trading areas or a researched source mention a listed place. Most companies will show "cannot be checked yet" until research finds trading areas. **Not tested with real research results** |
| V-24 | Send needs a second confirmation dialog | Built (dialog shows recipient, subject, attachment). **Not clicked through** |
| V-25 | A "How to use" Guide tab (and a ? button in the phone header) explaining Setup, the message templates, finding contacts, sending, follow-ups, statuses and fixes. A Getting started checklist at the top of Today: items tick themselves from real records (CV, Gmail, preferences, Hunter key, a researched company, a contact, a sent email); two are ticked by Warren (templates, guide). It disappears once every required item is done (the Hunter key is optional) and can be shown again from the Guide. It replaces the old checklist in Setup. Each item links to where to do it | **Tested** (16 Nov, dev server, real data, phone/iPad widths): checklist ticked from real state, manual tick and untick saved, Guide page and 4 tabs fit with no sideways scroll. 6 unit tests for the checklist rules. The auto-hide when everything is ticked is covered by a unit test only, not seen on screen |
| V-26 | Phone numbers: company phone and a phone per person, Call and WhatsApp buttons, sources shown, "where to look" links, manual add/edit | Number checks **unit-tested**; website search keeps only "+country code" numbers and marks them not confirmed. **Not clicked through in the app** (needs login) |
| V-27 | Call tab: outcome is one of Spoke / No answer / Wrong number; optional call-back date makes a task; a logged call (not a wrong number) starts the Day 7 and Day 21 reminders | Reminder and wrong-number rules **tested against the database**. Call-back task path and screen **not clicked through** |
| V-28 | Tasks tab: suggested tasks (from real records, no AI) approved or dismissed; own tasks; deadlines; links; approved suggestions tick themselves; due items on Today and a tab badge | Suggestion, tick-itself and dismiss rules **tested against the database**. Screens **not viewed** |
| V-29 | Network tab: people you know, paste-a-list, editable message template in Setup (default "Hello {Name}, how are you doing?"), WhatsApp with message, status, next-step task, warm company link, check-in and thank-you suggestions | Suggestion rules **tested against the database**. Screens and WhatsApp link **not viewed** |
| V-30 | Companies filters collapse behind one Filters button on a phone | Built. **Not viewed on a phone** |
| V-31 | Contact search reads the company's own pages (contact, careers, crewing, and pages the search returns) and keeps only emails and +country-code numbers actually written there; every one is labelled Seafarer recruitment / Not recruitment and India / Outside India / Office unknown with the words and page as evidence; confirmed by Warren overrides; wrong-desk or outside-India contacts do not count as ready | Labelling rules and page reading **unit-tested** (sample HTML); page reading run **read-only on a real company site** (Anglo-Eastern: correctly marked its Hong Kong and Philippines numbers as outside India). Screens **not viewed**; sites that build pages with scripts or block reading give nothing |
| V-32 | Find more companies is one tick list (all found, all details), bulk Add / Dismiss in one request, instant on screen, undo for dismiss, warning for names already on the list | Bulk actions and name matching built; name matching **unit-tested**. Screen **not viewed** |
