import { z } from "zod";
import { submitAnswer } from "@/server/attempts";
import { handle, parseBody, parseRoundIndex, playerIdFrom, textSchema } from "@/server/http";

const schema = z.object({
  text: textSchema,
  confirmCorrection: z.boolean().optional(),
  corrections: z.boolean().optional(),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string; i: string }> }) {
  const { id, i } = await ctx.params;
  return handle(async () => submitAnswer(id, parseRoundIndex(i), playerIdFrom(req), await parseBody(req, schema)));
}
