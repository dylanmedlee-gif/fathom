import type { Metadata } from "next";
import { dateInGameTz } from "@/lib/day";
import { PageShell } from "@/components/PageShell";
import { Logbook } from "./Logbook";

export const metadata: Metadata = { title: "Logbook · Fathom" };
export const dynamic = "force-dynamic";

export default function StatsPage() {
  return (
    <PageShell title="Logbook">
      <Logbook today={dateInGameTz(new Date())} />
    </PageShell>
  );
}
