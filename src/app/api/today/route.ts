import { todayInfo } from "@/lib/day";
import { handle } from "@/server/http";

export const dynamic = "force-dynamic";

export function GET() {
  return handle(async () => todayInfo());
}
