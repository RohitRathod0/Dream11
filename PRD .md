# PRD — Team India Live

AI second-screen companion for Indian fans following India at multi-sport Games (Asian Games / Olympics).
Built for the Dream11 assignment round. Deadline: 5 days from 6 Dec 2026.

---

## 0. How to use this PRD (instructions for Claude Code)

- Work **one phase at a time**, in order. After each phase: run its tests, show the result, and **stop and wait for my go-ahead**.
- **Strict scope.** Build only what this PRD says. No speculative features, no future-proofing, no extra abstractions.
- **Every file must be independently testable.** Each file in `lib/` gets a matching test in `tests/`.
- **Never invent sports data.** Every result, score, medal and athlete name in `data/` must come from a real source, with its URL stored in the record (`source` field). If you can't verify something, leave it out and tell me.
- Keep the code simple and readable. If a decision isn't covered here, pick the simplest option and note it in `DECISIONS.md`.

---

## 1. Problem

At a multi-sport Games, India competes in 40+ sports over ~15 days, across time zones. An Indian fan:

1. **Doesn't know which events matter right now.** The schedule is huge, and India's medal chances are buried in it.
2. **Doesn't know what's at stake mid-event.** "What does she need from here to win gold?"
3. **Misses things and can't catch up quickly.** "I was in class for 3 hours. What happened for India?"
4. **Doesn't know the rules** of sports they watch once every 2–4 years (shooting, archery, wrestling scoring).

Medal tables exist everywhere already. Context, stakes and catch-up don't.

## 2. Solution (one line)

A mobile-first web app that shows India's medal race plus three AI features: **"What's needed"**, **"Catch me up"** and **"Rules in 30s"**. It runs on a **replay of India's final day at Asian Games 2026 (Aichi-Nagoya)** with a time slider, so the live experience can be demoed even though no Games is running now.

## 3. Users

- Primary: an Indian casual-to-regular fan, 18–35, watching on a phone while doing something else, or catching up after missing events.
- Not targeting: hardcore analysts, bettors, fantasy players.

---

## 4. Scope

### In scope (MVP)
| # | Feature | AI? |
|---|---|---|
| F1 | Replay engine + time slider (the "clock" for the whole app) | No |
| F2 | Medal table (overall, top 10 + India pinned) that updates with the replay clock | No |
| F3 | India "Now / Next" feed: India's events sorted by status (live → upcoming → done), times in IST | No |
| F4 | **What's needed**: on a live featured event, 1–2 sentences on what India needs to medal/win | Yes (precomputed) |
| F5 | **Catch me up**: pick "away since X", get a ≤5-line summary of what happened for India in that window | Yes (precomputed per window bucket) |
| F6 | **Rules in 30s**: a short rules + scoring explainer per sport, tied to the current event | Yes (precomputed) |
| F7 | **Ask box**: a free-text question about India's Games, answered live by the LLM, grounded only in the app's data | Yes (live) |

### Out of scope (do NOT build)
Login/accounts, push notifications, live data feeds, betting/fantasy/predictions, chat or social features, watch-alongs, video, multiple Games editions, a database, admin panels, i18n.

---

## 5. Data

### 5.1 Verified facts to anchor the dataset (re-check against sources when building)
- Asian Games 2026, Aichi-Nagoya, Japan, 19 Sep – 4 Oct 2026.
- Final table: China 1st (169 G / 89 S / 83 B, 341 total), Japan 2nd (83 / 95 / 91, 269).
- India 4th: 21 G / 27 S / 37 B = 85. Uzbekistan also won 21 golds; India ranked above it on silvers.
- India's last competition day: 5 G, 2 S, 2 B (9 medals), across cricket, hockey, archery, golf and wrestling. Kumkum Anil Mohod won the women's individual recurve gold (a first for an Indian woman).
- **Verify the exact date** of India's final day (sources say 3 Oct 2026) and every event below before using it.

Sources to start from (fetch and verify):
- https://www.outlookindia.com/sports/others/india-final-medal-tally-asian-games-2026-fourth-place-standings-gold-silver-bronze-count-aichi-nagoya
- https://www.mykhel.com/more-sports/asian-games-2026-where-did-india-finish-medal-tally-gold-medals-and-key-highlights-455407.html
- https://khelnow.com/asian-games/final-medal-tally-asian-games-202610
- https://sundayguardianlive.com/sports/asian-games-2026-final-medal-tally-india-finish-4th-with-85-medals-full-list-of-gold-silver-bronze-winners-at-aichi-nagoya-298394/
- Day-wrap: https://www.outlookindia.com/sports/others/asian-games-2026-day-15-wrap-october-3-india-mens-hockey-cricket-team-kumkum-mohod-aditi-ashok-aman-sehrawat-antim-panghal

### 5.2 Replay window
- One day: India's final competition day, from roughly 08:00 to 23:00 IST.
- **Start table** = final table minus medals awarded during the replay window.
- **If you can't get every country's medals for that day from sources:** limit the medal table to India, Uzbekistan, China, Japan and South Korea, and show a small label: "Replay covers selected nations". Tell me before choosing this fallback.

### 5.3 Featured events
- 5–7 India events from that day get **key-moment snapshots** (e.g., "halftime: India 2–1", "after end 4: Mohod leads 5–3").
- Snapshots must come from match reports, with the source URL in the record. If a report doesn't give in-event detail, that event gets only `scheduled` and `final` states.

### 5.4 Files
```
data/
  games.json          # meta: name, dates, timezone, replay window
  medal_start.json    # medal table at replay start
  events.json         # all India events in the window + any medal events needed for the table
  sports_rules.json   # sport ids → names (rules text itself is generated, see §7)
  ai/                 # precomputed AI output (generated by scripts, committed)
    whats_needed.json
    catch_up.json
    rules.json
```

### 5.5 Schemas (Zod, in `lib/schema.ts`)
```ts
Medal = { country: string; code: string; gold: number; silver: number; bronze: number }

Event = {
  id: string
  sport: string                  // matches sports_rules.json id
  name: string                   // "Men's hockey final"
  indiaAthletes: string[]        // empty if not an India event
  startIST: string               // ISO with +05:30
  endIST: string
  isMedalEvent: boolean
  featured: boolean
  snapshots: { atIST: string; summary: string; source: string }[]
  result: null | { gold: string; silver: string; bronze: string[] }  // country codes
  indiaOutcome: null | "gold" | "silver" | "bronze" | "none"
  source: string
}
```
Bronze is an array because some sports award two bronzes (wrestling, boxing).

---

## 6. Architecture

- **Stack:** Next.js (App Router) + TypeScript + Tailwind. Vitest for tests. Zod for validation.
- **No database.** All data is JSON in the repo.
- **Clock:** the replay time is held in client state (a slider plus play/pause at 1×/10×/60×). Every view is a pure function of `(data, t)`.
- **LLM:** Gemini (free tier) primary, Groq (free tier) fallback. Called **only** from server code:
  - at build time by `scripts/precompute.ts` (F4, F5, F6)
  - at runtime by `app/api/ask/route.ts` (F7)
- Keys are only in env vars (`GEMINI_API_KEY`, `GROQ_API_KEY`). They never reach the client.

### Folders
```
app/
  page.tsx                 # single screen, mobile-first
  api/ask/route.ts         # F7
components/
  ReplayBar.tsx  MedalTable.tsx  NowNextFeed.tsx  EventCard.tsx
  WhatsNeeded.tsx  CatchUpSheet.tsx  RulesSheet.tsx  AskBox.tsx
lib/
  schema.ts       # Zod schemas + loaders
  replay.ts       # eventStatus(event, t), eventsAt(t), latestSnapshot(event, t)
  medals.ts       # medalTableAt(t), sorted gold → silver → bronze
  feed.ts         # indiaFeed(t): live / next / done
  catchup.ts      # bucketFor(fromT, toT) → precomputed key
  llm.ts          # generate(prompt): Gemini → Groq fallback → throws
  ratelimit.ts    # in-memory per-IP limit for /api/ask
scripts/
  validate-data.ts   # parses all data/ with Zod and checks totals
  precompute.ts      # writes data/ai/*.json
tests/
  <one test file per lib file>
```

---

## 7. AI features — detail

All prompts live in `lib/prompts.ts`. Every prompt:
- passes **only** the relevant JSON slice as context
- tells the model to use only the given data, never add facts, and return JSON
- returns output that is validated with Zod; invalid output is retried once, then skipped and logged

### F4 What's needed (precomputed)
- For each featured event and each snapshot, generate ≤2 sentences: India's current position and what it needs to medal or win.
- Key: `eventId:snapshotIndex`.
- Shown on the EventCard while the event is live.

### F5 Catch me up (precomputed)
- Options: "away 1h", "away 3h", "away 6h", "since morning".
- Precompute a summary for each option at every 30-minute replay step. `catchup.ts` maps `(t, option)` to the nearest key.
- Output: ≤5 bullet lines plus a one-line India medal delta (e.g., "+2 G, +1 B").

### F6 Rules in 30s (precomputed)
- One per sport in the replay: what wins, how scoring works, one thing to watch for. ≤80 words.

### F7 Ask box (live)
- `POST /api/ask { question, t }`. The server builds context from `eventsAt(t)` + `medalTableAt(t)`, so it never knows the future of the replay.
- Limits: question ≤200 chars; 5 requests/min per IP; 10s timeout.
- If both providers fail or the limit is hit, show a friendly message plus 3 suggested questions. Never show a raw error.

---

## 8. UI

- Mobile-first, max width ~430px, centered on desktop. Dark theme with India accent colours, kept subtle.
- One screen, from top to bottom:
  1. **ReplayBar** (sticky): replay clock in IST, slider, play/pause, speed.
  2. **India strip**: rank + G/S/B, with a delta badge when they change.
  3. **Now / Next feed**: EventCards. Live cards show the latest snapshot plus "What's needed".
  4. **Medal table**: top 10, India row highlighted and always visible.
  5. Floating buttons: **Catch me up** and **Ask**.
- Rules open from a "?" on each EventCard as a bottom sheet.
- Loading skeletons and empty states ("No India events live right now. Next up: …").

---

## 9. Phases (stop after each)

**Phase 1 — Data**
- Collect and verify data into `data/*.json` following §5. Write `scripts/validate-data.ts`.
- Done when: validation passes; India's start table + window medals = 21/27/37; each record has a `source`; you've listed for me anything you couldn't verify.

**Phase 2 — Core logic**
- `lib/schema.ts`, `replay.ts`, `medals.ts`, `feed.ts` + tests.
- Done when: tests cover the start of the window, mid-window, the end of the window, ties in the table (India vs Uzbekistan on silvers) and events with two bronzes.

**Phase 3 — UI on static data (no AI yet)**
- All components from §8 except AI content (placeholders allowed).
- Done when: the slider moves the whole UI consistently, it works at 375px width, and there are no console errors.

**Phase 4 — Precomputed AI**
- `lib/llm.ts`, `lib/prompts.ts`, `scripts/precompute.ts`, plus the F4/F5/F6 UI.
- Done when: `data/ai/*.json` is generated and committed; tests for `llm.ts` fallback use a mocked fetch; I spot-check 5 outputs against the data.

**Phase 5 — Ask box**
- `app/api/ask/route.ts`, `lib/ratelimit.ts`, `AskBox.tsx`.
- Done when: tests cover the rate limit and the "no future leakage" rule (an event ending after `t` is absent from the context).

**Phase 6 — Ship**
- Deploy to Vercel with env vars. Write a README (what it is, how to run it, data sources, AI design). Draft the 200-word note (§11).
- Done when: the deployed link works on mobile, and a cold load + first interaction takes under 3s.

---

## 10. Acceptance criteria (whole product)
- The live link works on a phone without login.
- At any slider position, the medal table, feed and AI text agree with each other.
- No result shown before its event ends in replay time.
- The app still works fully (except the Ask box) with both API keys removed.
- Every data record carries a source URL.

## 11. Submission note — draft template (≤200 words, I'll finalize)
- **Problem:** at the Asian Games India competed in 40+ sports over 15 days; fans couldn't tell what mattered now, what was at stake, or what they'd missed.
- **Solution:** Team India Live: India's medal race + What's needed, Catch me up, Rules in 30s, and Ask, on a replay of India's final day at Aichi-Nagoya 2026.
- **AI tools:** Claude Code (build), Gemini + Groq (generation and the live Ask box). Outputs are precomputed for speed and reliability, and the Ask box is live and grounded only in app data.
