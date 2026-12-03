import { completeAttempt, getResults } from "@/server/attempts";
import { handle, playerIdFrom } from "@/server/http";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(() => completeAttempt(id, playerIdFrom(req)));
}

export const dynamic = "force-dynamic";

/** Results of an already-complete attempt (used when reloading the results screen). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(() => getResults(id, playerIdFrom(req)));
}
