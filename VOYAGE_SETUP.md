# VOYAGE setup (what Warren must do once)

VOYAGE lives at `/voyage` inside the same app. It needs the normal app login, then its own VOYAGE password, which Warren creates himself the first time he opens it (stored only as a salted hash).

VOYAGE has three areas: **Today** (what needs you now), **Companies** (list or board, find more, each company's page) and **Setup** (profile, CV, job preferences, Gmail, Hunter/Apollo, password). Setup opens with a checklist.

Works with nothing extra: company directory, tiers, preferences and re-checks, CV upload, research and company discovery (uses the app's existing search services and Gemini), LinkedIn drafting, email drafting, pipeline, follow-up dates, Captain's Log, badges.

## What to connect where (summary)
| What | Where you get it | Where it goes |
|---|---|---|
| VOYAGE password | you choose it on first open | the app itself (stored as a salted hash) |
| Your name, contact, CV | you | VOYAGE > Setup |
| `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` | Google Cloud Console (section 1) | `.env.local` AND Vercel env vars, then redeploy |
| `HUNTER_API_KEY` (optional) | hunter.io > API | `.env.local` AND Vercel env vars, then redeploy |
| `APOLLO_API_KEY` (optional) | Apollo > Settings > Integrations > API | `.env.local` AND Vercel env vars, then redeploy |

The four key fields already exist, empty, in `.env.local`. `.env.local` only runs the app on your own computer; the live site reads Vercel's copy, so paste into both.

## 1. Gmail (needed to SEND applications and to DETECT replies)
Only Warren (or whoever owns the Gmail) can do this, in Google's own pages:
1. Go to console.cloud.google.com, create a project (any name).
2. APIs and Services > Library > search "Gmail API" > Enable.
3. APIs and Services > OAuth consent screen > User type "External" > fill the app name and your email.
4. Add the scopes `.../auth/gmail.send` and `.../auth/gmail.readonly` (and `userinfo.email`).
5. Add Warren's Gmail address under "Test users".
6. IMPORTANT: while the app is in "Testing", Google ends the sign-in every 7 days and Warren must reconnect. To avoid that, press "Publish app" (status "In production"). Google then shows an "unverified app" warning screen when Warren connects. For a personal tool with one user this is normal: Advanced > continue. Do not submit for verification.
7. Credentials > Create credentials > OAuth client ID > Web application. Add this Authorised redirect URI exactly:
   `https://chief-mate-viva.vercel.app/api/voyage/gmail/callback`
8. Copy the client ID and client secret into `.env.local` (`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`) and into Vercel > Settings > Environment Variables, then redeploy.
9. In VOYAGE > Setup press "Connect Gmail" and approve on Google's screen. The Gmail password is never entered into this app.

## 2. Hunter and Apollo (optional; used while free credits last)
- Hunter: hunter.io > API > copy the key into `HUNTER_API_KEY`. The free plan is 50 pooled credits a month at the time of checking. Hunter reports the real balance.
- Apollo: Settings > Integrations > API > create a key into `APOLLO_API_KEY`. Apollo's free plan gives 75 credits a month, but it is NOT confirmed that the free plan includes API access. If Apollo refuses, the app says so, charges nothing and you use LinkedIn or the company website.
- If a key is missing or its credits are used up, the app falls back to LinkedIn, company websites and manual research.

## 3. What every email needs before it can be sent
A valid recipient, the uploaded CV (Setup), a connected Gmail, and Warren pressing Send on that specific email. Nothing is ever sent automatically and there is no batch send.

## Privacy, plainly
VOYAGE data (companies, contacts, drafts, the CV file, and the encrypted Gmail sign-in) is stored in the app's own Neon database and server settings. Whoever administers that database and the Vercel project can technically read it. The VOYAGE password keeps other people who can open the app out of it, but it is not protection against the administrator. Text of drafts and company names is sent to Google (Gemini) and to the search services when researching or drafting.
