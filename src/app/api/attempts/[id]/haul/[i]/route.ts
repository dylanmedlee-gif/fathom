import { getHaul } from "@/server/attempts";
import { handle, parseRoundIndex, playerIdFrom } from "@/server/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string; i: string }> }) {
  const { id, i } = await ctx.params;
  return handle(() => getHaul(id, parseRoundIndex(i), playerIdFrom(req)));
}
