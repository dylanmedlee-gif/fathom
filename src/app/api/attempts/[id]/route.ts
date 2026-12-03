import { getAttemptState } from "@/server/attempts";
import { handle, playerIdFrom } from "@/server/http";

export const dynamic = "force-dynamic";

/** Resume support: current state of an attempt (finalizes overdue rounds). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(() => getAttemptState(id, playerIdFrom(req)));
}
