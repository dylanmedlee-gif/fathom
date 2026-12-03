import type { Metadata } from "next";
import { PageShell } from "@/components/PageShell";
import { ArchiveList } from "./ArchiveList";

export const metadata: Metadata = { title: "Archive · Fathom" };

export default function ArchivePage() {
  return (
    <PageShell title="Archive">
      <p className="mb-4 text-sm text-muted">Every past board, replayable forever. Archive dives are practice.</p>
      <ArchiveList />
    </PageShell>
  );
}
