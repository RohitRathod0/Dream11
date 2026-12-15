import { createLiveAskHandler } from "@/lib/live/askHandler";
import { liveService } from "@/lib/live/instance";
import { createRateLimiter } from "@/lib/ratelimit";

// POST /api/live/ask { question }. 5 requests/min per IP, 10 s timeout.
export const POST = createLiveAskHandler({ service: liveService, limiter: createRateLimiter({ limit: 5, windowMs: 60_000 }), timeoutMs: 10_000 });
