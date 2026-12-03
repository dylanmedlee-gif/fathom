import { z } from "zod";
import { createAttempt } from "@/server/attempts";
import { handle, parseBody, playerIdFrom } from "@/server/http";

const schema = z.object({
  mode: z.enum(["daily", "archive", "endless"]),
  dayNumber: z.number().int().positive().optional(),
  recentPromptIds: z.array(z.string().max(80)).max(21).optional(),
});

export function POST(req: Request) {
  return handle(async () => createAttempt(playerIdFrom(req), await parseBody(req, schema)));
}
