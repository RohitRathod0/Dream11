import { connection } from "next/server";
import { liveService } from "@/lib/live/instance";

// GET /api/live: India's current cricket matches with an AI line for each live one.
// The feed is cached for 2 minutes per server (lib/live/service.ts).
export async function GET(): Promise<Response> {
  await connection(); // run per request, never prerendered at build time (the feed would freeze)
  return Response.json(await liveService.get(), { headers: { "cache-control": "no-store" } });
}
