import { createAskHandler } from "@/lib/askHandler";
import { createRateLimiter } from "@/lib/ratelimit";

// F7: POST /api/ask { question, t }. 5 requests/min per IP, 10 s timeout. See lib/askHandler.ts.
export const POST = createAskHandler({ limiter: createRateLimiter({ limit: 5, windowMs: 60_000 }), timeoutMs: 10_000 });
