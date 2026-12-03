import { z } from "zod";
import { saveFeedback } from "@/server/attempts";
import { handle, parseBody, playerIdFrom } from "@/server/http";

const schema = z.object({
  attemptId: z.string().min(1).max(64),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  note: z.string().max(500).optional(),
});

export function POST(req: Request) {
  return handle(async () => saveFeedback(playerIdFrom(req), await parseBody(req, schema)));
}
