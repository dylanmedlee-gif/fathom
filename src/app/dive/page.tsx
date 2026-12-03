import { Suspense } from "react";
import type { Metadata } from "next";
import { DiveClient } from "./DiveClient";

export const metadata: Metadata = { title: "Dive · Fathom" };

export default function DivePage() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-muted">Descending…</p>}>
      <DiveClient />
    </Suspense>
  );
}
