"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import { useStore } from "@/lib/client/storage";

export function ArchiveList() {
  const { history } = useStore();
  const [days, setDays] = useState<{ dayNumber: number; date: string }[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    api<{ dayNumber: number; date: string }[]>("/api/archive")
      .then(setDays)
      .catch(() => setError(true));
  }, []);

  if (error) return <p className="text-coral">Signal lost. Reload to try again.</p>;
  if (!days) return <p className="text-muted">Loading…</p>;
  if (days.length === 0) return <p className="text-muted">No past boards yet. Come back tomorrow.</p>;

  const best = new Map<number, number>();
  for (const h of history) {
    if ((h.mode === "daily" || h.mode === "archive") && h.dayNumber) {
      best.set(h.dayNumber, Math.max(best.get(h.dayNumber) ?? 0, h.score));
    }
  }
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {days.map((d) => (
        <li key={d.dayNumber}>
          <Link href={`/dive?mode=archive&day=${d.dayNumber}`} className="panel block p-3 hover:border-cyan">
            <span className="font-pixel block text-xs text-cyan">#{d.dayNumber}</span>
            <span className="block text-sm text-muted">{d.date}</span>
            <span className="mt-1 block text-sm">
              {best.has(d.dayNumber) ? (
                <>
                  best <span className="font-pixel text-xs">{best.get(d.dayNumber)}</span>
                </>
              ) : (
                <span className="text-muted">not dived</span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
