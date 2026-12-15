# Team India Live

A mobile-first second screen for Indian fans at a multi-sport Games. It shows India's medal race and what India is doing right now, plus four AI features: **What's needed**, **Catch me up**, **Rules in 30s** and **Ask**.

No Games is running at the moment, so the app replays **India's final competition day at the 20th Asian Games, Aichi-Nagoya 2026 (3 Oct 2026, 05:00–19:00 IST)** from real, sourced data. A time slider drives the whole screen, so the "live" experience can be tried at any moment of that day.

**Live demo:** _add the Vercel link here_

## What it does

| | Feature | How |
|---|---|---|
| F1 | Replay clock: slider, play/pause, 1× / 10× / 60× | Client state; every view is a pure function of (data, t) |
| F2 | Medal table: top 10, India highlighted and always visible | `lib/medals.ts`, gold → silver → bronze |
| F3 | India feed: live now / next up / results, in IST | `lib/feed.ts` |
| F4 | **What's needed**: 1–2 sentences on what India needs, on live featured events | AI, precomputed per snapshot |
| F5 | **Catch me up**: "away 1h / 3h / 6h / since morning", ≤5 lines plus the medal change | AI, precomputed per 30-min step |
| F6 | **Rules in 30s**: what wins, scoring, one thing to watch, ≤80 words | AI, precomputed per sport |
| F7 | **Ask**: free-text question (≤200 chars) about India's Games | AI, live, grounded only in the data at t |

A result never appears before its event ends in replay time. This applies to the medal table, feed, AI text and Ask context alike.

## India this week

The Live tab lists India's events in sports with no free live-score feed: archery, squash, weightlifting, the Khelo India Youth Games and the Prime Volleyball League. Each one's dates, place and official results link are in `data/india_events.json`, checked against an official source (`source`). `lib/live/events.ts` marks each event as on now, coming up or ended by IST date, and the cards link out to the official live results.

## Run it

Requires Node 26.14+ (see `.nvmrc`). No database, no login, no Python.

```bash
npm ci
npm run dev          # http://localhost:3000
npm test             # Vitest: lib/ logic, LLM fallback (mocked fetch), rate limit, no-future-leakage
npm run validate     # checks data/ with Zod: totals, sources, times
npm run build        # production build
```

Everything except **Ask** works with no API keys. The AI text for F4–F6 is read from `data/ai/*.json`, which is committed. Without it, Catch me up falls back to plain bullets from the data.

### API keys (optional, server-side only)

| Variable | Used by |
|---|---|
| `GEMINI_API_KEY` | primary model (default `gemini-3.8-flash`, override with `GEMINI_MODEL`) |
| `GROQ_API_KEY` | fallback model (default `openai/gpt-oss-120b`, override with `GROQ_MODEL`) |
| `CRICAPI_KEY` | **Live now** tab: India's current cricket matches from CricAPI (cricketdata.org, free key) |

Set them as environment variables in your shell or in the Vercel project settings. Never put them in a file in the repo. They are read only by server code: `scripts/precompute.ts` and `app/api/ask/route.ts`.

### Regenerating the AI text

```bash
npm run precompute                  # fills missing or stale entries (about 130 calls, ~14 min on free tiers)
npm run precompute -- --force       # regenerate everything
npm run precompute -- --only=rules  # one file: whats_needed | catch_up | rules
```

Each entry stores a hash of its prompt, so re-running redoes only what is missing or whose data or prompt changed. It is safe to re-run after a rate limit.

### Deploy (Vercel)

Import the GitHub repo in Vercel (framework: Next.js, default settings). Set **Node.js Version** to 26.x, and add `GEMINI_API_KEY` / `GROQ_API_KEY` under Environment Variables for the Ask box.

## Live now tab

India's current cricket matches from the CricAPI `currentMatches` feed (`lib/live/cricapi.ts`), filtered to India sides (men, women, A, U19). The feed is cached for 2 minutes per server, so visitors don't spend the daily quota (`lib/live/service.ts`). Live matches get an AI "What's needed" line, generated once per score change and cached; scores never wait on the AI. Ask works on the live matches too (`/api/live/ask`). Without `CRICAPI_KEY` the tab says the feed isn't set up, and the Asian Games replay works as before.

## AI design

- **Server only.** Models are called by the precompute script (F4–F6) and by `/api/ask` (F7), never from the browser. Gemini goes first; Groq takes over on a missing key, HTTP error, empty reply or timeout (`lib/llm.ts`).
- **Precomputed where possible.** F4–F6 are generated ahead of time and committed. They load instantly, cost nothing per visit, can be reviewed, and still work if both providers are down.
- **Grounded in a slice of data.** Each prompt (`lib/prompts.ts`) passes only the JSON it needs and tells the model to use only those facts and return JSON. Output is validated with Zod (sentence, bullet and word limits). Invalid output is retried once, then skipped and logged.
- **No future leakage.** Prompts are built from what is known at that moment: `viewAt(event, t)` drops results, end times and later snapshots of events that haven't ended. Tests check this for every snapshot, every catch-up window and every 15 minutes of Ask context.
- **Numbers come from code.** The catch-up medal line ("+2 G, +1 B") and every medal count on screen come from `medalTableAt`, never from model text. They can't disagree.
- **Ask box limits.** Question ≤200 chars, 5 requests/min per IP (in memory), 10 s timeout. On any failure the user sees a friendly message and 3 suggested questions for the current moment; raw errors stay in the server log. The question is passed to the model as data, not as instructions.

## Project layout

```
app/page.tsx              single screen (client): replay clock + all views
app/api/ask/route.ts      F7 endpoint (thin wrapper over lib/askHandler.ts)
components/               ReplayBar, MedalTable, NowNextFeed, EventCard, WhatsNeeded,
                          CatchUpSheet, RulesSheet, AskBox, Sheet
lib/schema.ts             Zod schemas + data loaders
lib/replay.ts             clock, event status, redacted event views
lib/medals.ts             medal table at t, deltas
lib/feed.ts               India live / next / done
lib/catchup.ts            catch-up buckets and context
lib/ask.ts                Ask request, context at t, suggested questions
lib/askHandler.ts         Ask server logic (rate limit, LLM, fallbacks)
lib/ratelimit.ts          in-memory sliding window
lib/llm.ts                Gemini → Groq client
lib/prompts.ts            all prompts
scripts/validate-data.ts  data checks
scripts/precompute.ts     writes data/ai/*.json
tests/                    one test file per lib file
```

Design decisions and deviations from the PRD are logged in [DECISIONS.md](DECISIONS.md).

## Data sources

Every record in `data/` carries a `source` URL, and `npm run validate` fails without one.

- **Official results** (results.asiangames2026.org): medallists PDFs, used for results and event end times.
- **Official schedules** (aichi-nagoya2026.org): venue opening and session schedules, used for end times where no result timestamp exists.
- **Wikipedia**: "Chronological summary of the 2026 Asian Games" (every 3 Oct medal event) and the per-sport pages; checked against the official PDFs.
- **Olympics.com**: event and result reports.
- **News**: Indian Express (India schedule, hockey result), Hindustan Times and Mint live blogs (cricket and hockey timestamps), BBC, CNBC-TV18.
- **Medal tables**: Outlook India and Khelnow (final table and end of 2 Oct).

## Data notes

All data is in `data/`, and every record carries a `source` URL. `npm run validate` checks the data.

**Medal table at replay start.** `data/medal_start.json` is derived, not copied. It is the final medal table minus every medal awarded on 3 Oct (`data/events.json`) and the two equestrian events on 4 Oct. This guarantees the replay ends exactly on the real final totals.

Compared with the tables newspapers published at the end of 2 Oct, the derived start table:

- matches exactly for India (16/25/35) and Uzbekistan (20/23/22), the race for 4th place;
- has the **same top-10 order**: CHN, JPN, KOR, UZB, IND, IRI, THA, KAZ, BRN, MAS;
- differs by 1–2 medals for a few other nations:

| Nation | Derived start | Published 2 Oct |
|---|---|---|
| China | 164 / 81 / 74 | 162 / 81 / 73 |
| Japan | 73 / 83 / 86 | 72 / 83 / 85 |
| South Korea | 33 / 40 / 62 | 33 / 39 / 62 |
| Thailand | 15 / 11 / 18 | 15 / 11 / 17 |
| Kazakhstan | 12 / 22 / 44 | 12 / 21 / 44 |
| Hong Kong | 7 / 18 / 22 | 7 / 17 / 22 |

The likely cause is that either the 3 Oct medal list we used (Wikipedia's chronological summary, checked against official result PDFs) is missing a few medals, or the published 2 Oct tables were incomplete when they went out. These sources already disagree with each other: Business Standard and Khelnow give different 2 Oct numbers.

**Event end times** (`endSource`):

- `result_pdf` (21): timestamp on the official medallists PDF.
- `news` (2): first news report of the result (India's cricket and hockey finals).
- `schedule` (21): scheduled end of that day's session in the official venue schedule. These are approximate, but medals never show before the session ends.
- `placeholder`: none.

**Snapshot times.** Snapshots with `timeApprox: true` (archery, wrestling) use the scheduled start of the next round, because the result of the previous round was known by then. Cricket and hockey snapshots use live-blog timestamps.
