# Team India Live

AI second-screen companion for Indian fans, running on a replay of India's final competition day (3 Oct 2026) at the Asian Games in Aichi-Nagoya.

_Full README (how to run, AI design) comes in Phase 6._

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
