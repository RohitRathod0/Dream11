import { createLiveService } from "./service";

// One Live service per server instance, shared by /api/live and /api/live/ask.
export const liveService = createLiveService();
