import { startRound } from "@/server/attempts";
import { handle, parseRoundIndex, playerIdFrom } from "@/server/http";

export async function POST(req: Request, ctx: { params: Promise<{ id: string; i: string }> }) {
  const { id, i } = await ctx.params;
  return handle(() => startRound(id, parseRoundIndex(i), playerIdFrom(req)));
}
