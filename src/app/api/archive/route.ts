import { listArchive } from "@/server/attempts";
import { handle } from "@/server/http";

export const dynamic = "force-dynamic";

export function GET() {
  return handle(() => listArchive());
}
