# Decisions

Choices not covered by the PRD, or where the PRD had to bend to the real data.

## Phase 1: Data

1. **Replay window is 05:00–19:00 IST on 3 Oct 2026, not 08:00–23:00.** Japan is 3.5h ahead of IST, so India's final day ran from about 02:40 IST (golf round 4) to 17:44 IST (last wrestling medallists report). 05:00 is just before the first archery quarter-final (05:30); golf is already live when the replay starts. The end was first agreed as 18:00, then moved to 19:00 because three scheduled evening sessions in Japan end after 18:00 IST: football 19:00, padel 18:45, volleyball 18:40.

2. **Start table = final table − all 3 Oct medals − the 4 Oct equestrian medals.** The PRD says "final minus window medals". But two equestrian events on 4 Oct (QAT, UAE, KSA) came after the window, so they are subtracted too, kept in `data/medal_final.json → afterWindow`. `medal_final.json` is an extra file used only by `validate-data.ts`, to prove start + window + after-window = final. The top-10 order matches the published end-of-2-Oct tables; differences of 1–2 medals for some nations are explained in README "Data notes".

3. **All nations are covered, so there is no "selected nations" fallback.** Every 3 Oct medal event (44) comes from Wikipedia's "Chronological summary of the 2026 Asian Games", checked against the official medallists PDFs where they exist.

4. **End times (`endSource`).**
   - `result_pdf` (21): the "Report Created" timestamp on the official Medallists PDF, converted JST → IST (−3:30).
   - `news` (2): India's cricket final (13:32, Hindustan Times live blog "GOLD FOR INDIA!") and hockey final (17:18, first Indian Express report).
   - `schedule` (21): the session's "Competition Ends" time on 3 Oct in the official Venue Opening Schedule (as of 28 Sep). Padel isn't listed there, so it uses the official Session Schedule (21 Sep), 10:00–22:15 JST. Where a discipline had two sessions that day and the PDF doesn't say which held the final, the later session is used (rhythmic gymnastics; volleyball, where Okazaki ends later than Komaki).
   - `placeholder` (0): replay window end. Allowed by the schema, but no event currently needs it.

5. **Start times.** For India events, the start is India's first scheduled bout or round that day (Indian Express schedule), except hockey, where the start was delayed to 15:40 (Mint live blog). Non-India events have `startIST = endIST`. They are instants for the medal table and don't appear in India's feed.

6. **Snapshot `timeApprox`.** For archery and wrestling, `atIST` is the scheduled start of the *next* round (Indian Express schedule), when the result of the previous round was known, so `timeApprox: true`. Cricket and hockey snapshots use live-blog timestamps, so `timeApprox: false`.

7. **Bronzes from semi-final-only events.** In sepak takraw and tennis, losing semi-finalists get bronze without a bronze match. Wikipedia marks these as decided on an earlier day, so they stay in the start table and the 3 Oct `result.bronze` is `[]`, with an explanatory `note`. This is what makes India's day come out at 5/2/2 (India's sepak takraw bronze came earlier) and Uzbekistan's at +1/+2/+2.

8. **Schema additions** (beyond PRD §5.5): `endSource`, `snapshots[].timeApprox`, optional `resultSummary` (final-result text for India events), optional `note`. `source` may hold several URLs separated by `" ; "`. `Medal` records live inside files that carry a file-level `source`.

9. **Featured events (6):** women's recurve (Kumkum), men's recurve, cricket, hockey, Aman FS 57kg, Antim WW 53kg. Women's golf is not featured: no timestamped in-round source was found, so it gets only `scheduled` and `final` states.

10. **`lib/schema.ts` was written in Phase 1** because `validate-data.ts` needs the Zod schemas. It is covered by tests in Phase 2.

11. **Toolchain:** Next.js 16.5 (create-next-app), Zod 4, Vitest 5, tsx. `@types/node` pinned to ^22 to satisfy Vitest's peer range.

## Phase 2: Core logic

12. **The replay clock `t` is epoch milliseconds.** All `lib/` functions take `t` and, for testability, optional data arguments that default to the real data.
13. **An event is `done` from the instant `t >= endIST`.** Its result, `indiaOutcome` and `resultSummary` appear only then. Before that, `viewAt` and `eventsAt` return them as null or absent, and snapshots after `t` are filtered out. `eventsAt(t)` returns a redacted view of every event (upcoming ones included, for "Next up"). Phase 5 will build the Ask context from these views, so nothing after `t` can leak.
14. **Medal table ranking:** gold → silver → bronze. Rows tied on all three share a rank and are listed by country name. `topWithIndia` appends India's row when it is outside the top n.
15. **Rolldown native bindings as root `optionalDependencies`.** Vitest runs on rolldown, which is installed as a peer dependency of Vite. npm 11 leaves a peer's platform-specific optional packages out of the lockfile (npm/cli#4828), so Vitest failed with "Cannot find native binding" after any `npm install`. Regenerating the lockfile fixed it only until the next install. Declaring `@rolldown/binding-{win32-x64-msvc,linux-x64-gnu,darwin-arm64}` at 1.3.4 in `optionalDependencies` keeps them in the lockfile, which survives `npm install` and `npm ci`. **Bump these versions together with vitest/rolldown.** Next.js's own Linux binaries (SWC, lightningcss, Tailwind oxide) were already in the lockfile.
16. **Node pinned to the current LTS, 26.14.0** (`.nvmrc`, `engines.node >=26.14.0`). The local machine still runs Node 22.19.0, which only produces an engine warning.

## Phase 3: UI on static data

17. **`app/page.tsx` is a single client component** that holds the replay clock (`t`, play/pause, speed) and derives everything else with `medalTableAt(t)` and `indiaFeed(t)`. The JSON data ships in the client bundle; there is no fetching. The default speed is 60× (1 real second = 1 replay minute), so the full day plays in 14 minutes. Pressing play at the end restarts from 05:00.
18. **India strip and delta badge:** the badge shows medals India won in the last 30 replay minutes (`medalDelta`). It is a pure function of `t`, so it behaves the same when scrubbing the slider back and forth.
19. **The live feed lists featured events first**, then by start time. At midday 13 India events are live, and otherwise the events with snapshots (cricket, wrestling finals) sit below golf and taekwondo.
20. **`components/Sheet.tsx`** is a shared bottom sheet for Rules, Catch me up and Ask (not in the PRD's file list), to avoid three copies.
21. **Placeholders until Phases 4/5:** "What's needed" shows a dashed "coming soon" box on live featured cards; the Rules and Catch-up sheets show skeleton lines; the Ask input is disabled. Data is static, so there is nothing else to load.
22. **Snapshot times with `timeApprox: true` are shown as "by ~HH:MM".**

## Phase 4: Precomputed AI

23. **Models:** Gemini `gemini-3.8-flash` (stable, on the free tier) is primary, and Groq `openai/gpt-oss-120b` (a Groq production model) is the fallback. Groq shut down `llama-3.3-70b-versatile` in August 2026, and from 1 Dec 2026 Google reroutes `gemini-2.5-flash` to another model, so both older defaults were avoided. Either can be overridden with `GEMINI_MODEL` / `GROQ_MODEL`. Keys are read from env vars only and sent in headers (`x-goog-api-key`, `Authorization`), never in URLs or logs.
24. **Retry semantics:** `generate()` tries Gemini, then Groq, on a missing key, HTTP error, empty reply, network error or timeout (20 s per call). `generateJson()` retries **once** on invalid JSON or a Zod failure, then throws. `precompute.ts` logs the skipped entry and exits 1, and the UI simply doesn't show that entry.
25. **What each prompt sees.** F4 gets the event as it stood at that snapshot (`viewAt(event, snapshot time)`), so no result or later snapshot. F5 gets `catchUpContext(from, to)`, built from `viewAt(e, to)`. F6 gets only the sport name and today's event names. Tests check, at every snapshot and every catch-up window, that nothing after the cut-off appears. F4 may use general knowledge of the competition *format* (e.g. a semi-final win guarantees silver), and F6 is general rules knowledge by nature. Neither may add athletes, scores or results.
26. **The catch-up medal line ("+2 G, +1 B") is computed in code**, from the same `medalTableAt` as the table, not written by the model. It can't disagree with the medal table.
27. **Catch-up buckets round `t` down** to the 30-min step (rounding to the nearest would sometimes show results up to 15 minutes early). The sheet shows the window it covers ("India, 11:00–12:00 IST"). Windows with no India news (all four at 05:00) are written by code without a model call. Identical windows (e.g. "away 6h" and "since morning" before 11:00) are generated once.
28. **Fallback without AI output:** if a catch-up entry is missing, the sheet shows plain bullets built from the same context (`fallbackBullets`). A missing F4 entry hides the box, and a missing F6 entry shows "not available yet". The app works fully with no keys and no generated files.
29. **Precompute is incremental.** Each entry stores a hash of its prompt. Re-running keeps entries whose hash matches and redoes the rest, so a rate-limited or interrupted run can be resumed, and a data or prompt change regenerates only what it affects (`--force` redoes everything). Calls are spaced 6.5 s apart (`PRECOMPUTE_DELAY_MS`) to stay under free-tier per-minute limits.
30. **Rules output has three fields** (`wins`, `scoring`, `watch`) instead of one paragraph, matching the PRD's "what wins, how scoring works, one thing to watch for". The 80-word limit is checked on all three together.

## Phase 5: Ask box

31. **"No future leakage" is enforced on what is shown about each event, not by dropping events.** The PRD says "an event ending after `t` is absent from the context". The Ask context still lists live and upcoming events, so "what's India's next event?" can be answered, but with no result, outcome, result summary, end time or later snapshot. Non-India events not yet ended show no time at all, because their start equals their medal time. Tests check this every 15 minutes across the day, plus a fixture one minute before and after an event's end.
32. **Server logic lives in `lib/askHandler.ts`** (not in the PRD's file list), with `app/api/ask/route.ts` as a one-line wrapper. Tests can then call the handler with a mocked fetch and a fresh rate limiter. Ask-specific pure code (request schema, context, suggested questions, messages) is in `lib/ask.ts`, which the client also imports.
33. **Rate limit:** an in-memory sliding window, 5 requests/min per IP (`x-real-ip`, else the first `x-forwarded-for` entry). Every request counts, invalid ones included, and blocked requests don't extend the block. On Vercel each warm serverless instance keeps its own count, so the limit is per instance. That is enough to protect the free model tiers without adding a database, which the PRD rules out.
34. **Timeouts:** each provider call times out after 8 s, and the whole request after 10 s (`Promise.race`). The client gives up after 12 s and shows the same friendly message.
35. **Responses:** 200 `{ok: true, answer, asOf}`. Invalid input → 400, rate limited → 429 with `Retry-After`, providers failed or timed out → 503. Every failure body is `{ok: false, message, suggestions}` with a friendly message and 3 questions for the current moment. Raw errors are logged only on the server. Browsers log non-2xx responses to the console themselves ("Failed to load resource"); proper status codes were kept over a clean console on the failure path.
36. **Prompt injection:** the fan's question is placed in the JSON data as `"question"`, and the system prompt says to treat it only as a question. Off-topic questions get a polite refusal.

## Phase 6: Ship

37. **Deploy is done by the user** in the Vercel dashboard (GitHub import). The CLI had no credentials on this machine. The README covers the Node version and env vars.
38. **Submission note** is `NOTE.md` (200 words), following PRD §11.

## Phase 7: Match details

39. **Tapping an India event opens a details sheet** (`components/MatchSheet.tsx`): venue and city, time, India's athletes, the updates so far, and once the event has ended the podium, India's outcome and the Player of the Match. It is re-derived from `viewAt(event, t)` on every tick, so it keeps updating while the replay plays.
40. **Venues** (`event.venue`, all 18 India events): the venue for that sport on 3 Oct in the official Venue Opening Schedule (28 Sep), with the city from the official Guidebook's "Sports & Venues at a Glance". Volleyball had two venues; India's 5th–6th match vs Thailand is placed at Okazaki Chuo Sogo Park Gymnasium by the official match result PDF. The venue is known before an event starts, so it is never hidden.
41. **Player of the Match** (`event.playerOfMatch`) is a result: `viewAt` hides it until the event ends. Only the cricket final has one (Abhishek Sharma, Free Press Journal). The hockey final has none: the FIH match page and the tournament awards report list no award for it, so none is shown. Individual events have no such award; their podium is the equivalent.
42. **Ask** gets India events' venues, and the Player of the Match once an event is done.

## Phase 8: Redesign (broadcast scoreboard)

43. **Look:** direction A of the three mockups ("broadcast scoreboard"), with direction C's day timeline as the replay control. Dark navy, Barlow Condensed for numbers and headings (via `next/font`), saffron as the one accent, medal colours only for medals. Colours are Tailwind theme tokens in `app/globals.css`.
44. **The timeline is the scrubber.** It marks each moment India won a medal, but only medals already won by `t` (`medalMoments(feed)` reads only events that are done), so the bar never reveals a result ahead of the clock.
45. **Scoreboard race line:** the nations just above and below India, with the deciding gap ("1 silver behind"), from `neighbours()` and `medalGap()` in `lib/medals.ts`.
46. **Live score cards stay text.** Snapshots are free text from match reports, so headline live events get a banner card with the latest update rather than a parsed scoreline.

## Phase 9: AI text and per-event Ask

47. **The precomputed AI files had never been filled** (`data/ai/*.json` were empty), so "Rules in 30s" showed "not available yet" for every sport and "What's needed" never appeared. They were generated with `npm run precompute` on Groq (Gemini's key header can't be injected in the build environment). Running it in a sandbox behind a proxy needs `NODE_USE_ENV_PROXY=1` for Node's fetch. Five rules explainers were corrected by hand after review (breaking, ju-jitsu, tennis, golf, beach volleyball); their hashes still match the prompt, so a re-run keeps them. Five "What's needed" lines (hockey, two wrestling, two cricket) and five "Catch me up" bullets (India "chasing" when it batted first) were corrected the same way. Groq's free tier allows 200k tokens a day per model, and the main run used up `openai/gpt-oss-120b`'s, so the last eight long-window "Catch me up" entries were generated with `GROQ_MODEL=openai/gpt-oss-20b` (recorded in each entry's `model`) and checked against the data; one bullet (a wrestling "repechage" that didn't happen) was corrected. `validate-data` now fails if any sport lacks a rules explainer or any featured update lacks its "What's needed" line.
48. **Ask about one event.** Every event's details sheet has an Ask box. The request carries `eventId` (validated against India events); the prompt names that event as built from the data (never from the fan's text), so "who won?" refers to it. Suggested questions fit the event's status at `t` and never mention a result or Player of the Match before it ends.
49. **Ask sends compact JSON.** The whole day's data pretty-printed was ~8.9k tokens, over Groq's free-tier per-minute token limit (HTTP 413). Compact JSON is ~5.7k. Precomputed prompts keep pretty JSON so their stored hashes stay valid.
50. **Live events without updates.** 12 of India's 18 events have no in-progress source (golf, most wrestling, taekwondo, sailing, volleyball, rugby). Asking "how is India doing?" about one got a bare "the data doesn't have it". Now: its suggested questions are ones the data can answer (who, where, medals so far); Ask explains that live scores for it aren't in the app and the result appears when it ends, and gives what is known; the card and details sheet say "No live scores · result when it ends".
51. **Ask reasons from the data.** Asked how many "points" Malaysia needed to finish first, Ask said the data didn't have it, though the 5-1 final score answers it. Ask's own instructions (not the shared base prompt, so precomputed hashes stay valid) now allow simple arithmetic on the data and general knowledge of how a sport is scored, answer in the right scoring word, and read "what did they need" from the score. The worked example uses invented numbers so the real result can't leak before its event ends. Checked against the live model: that question, a spoiler attempt mid-match, a prediction request, a medal count and an off-topic request all answered correctly.

## Phase 10: Live now tab

52. **Live mode** (applied from `live-mode.patch`): India's current cricket from CricAPI, cached 2 minutes per server, with an AI "What's needed" line per score change and a live Ask. Two fixes on top of the patch: `/api/live` calls `connection()`, because the build otherwise prerendered it as a static file and the feed would have frozen at build time; and `IndiaThisWeek` reads the date in the browser only (`useSyncExternalStore`), because a date read during prerender fails the build. The real CricAPI response could not be checked against `lib/live/cricapi.ts` from the build machine (no key there); the schema keeps every field optional and parses each match on its own, so an unexpected field drops one match, not the list.
53. **India this week** (`data/india_events.json`): five events in sports without a free live feed, each checked against an official page. The India vs Sri Lanka and India Women in South Africa cricket series are left to the CricAPI feed, as asked; they weren't added because the feed couldn't be checked from here.
