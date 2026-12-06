# Team India Live: submission note (draft)

**Problem.** At the Asian Games, India competed in 40+ sports over 15 days, across time zones. Fans couldn't tell which events mattered right now, what was at stake mid-event, or what they had missed while away. Medal tables exist everywhere; context does not.

**Solution.** Team India Live is a mobile-first second screen: India's medal race and a live/next/results feed, plus four AI features. *What's needed* says what India needs to win or medal in a live event. *Catch me up* summarises what you missed in up to five lines. *Rules in 30s* explains a sport. *Ask* answers free-text questions. It runs on a replay of India's final day at Aichi-Nagoya 2026 (5 golds, up to 4th in the table) built from sourced, official data. A time slider makes the live experience demoable any time, and no result appears before its event ends.

**AI tools.** Claude Code built the app. Gemini, with Groq as fallback, generates the text. What's needed, Catch me up and Rules are precomputed for speed and reliability. Ask is live, rate-limited, and grounded only in the app's data at the current replay time. Every output is schema-validated, and every medal count comes from code, not the model.

<!-- under 200 words; add the Vercel URL -->
