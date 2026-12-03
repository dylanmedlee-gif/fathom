import { restartAttempt } from "@/server/attempts";
import { handle, playerIdFrom } from "@/server/http";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(() => restartAttempt(id, playerIdFrom(req)));
}
