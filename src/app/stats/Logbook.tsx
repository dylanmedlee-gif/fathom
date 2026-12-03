"use client";

import { useState } from "react";
import { computeStreaks } from "@/lib/progress";
import { HAUL_ORDER, TIERS, type RoundTier } from "@/lib/tiers";
import { updateStore, useHydrated, useStore } from "@/lib/client/storage";
import { modeLabel } from "@/lib/client/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { TierBadge } from "@/components/TierBadge";

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="panel p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-pixel mt-1 text-sm">{value}</p>
    </div>
  );
}

export function Logbook({ today }: { today: string }) {
  const hydrated = useHydrated();
  const { history } = useStore();
  const [confirm, setConfirm] = useState(false);
  if (!hydrated) return <p className="text-muted">Loading…</p>;

  const { current, longest } = computeStreaks(history, today);
  const official = history.filter((h) => h.official);
  const best = official.length ? Math.max(...official.map((h) => h.score)) : null;
  const avg = official.length ? Math.round(official.reduce((s, h) => s + h.score, 0) / official.length) : null;
  const counts = new Map<RoundTier, number>();
  for (const h of history) for (const t of h.tiers) counts.set(t, (counts.get(t) ?? 0) + 1);
  const recent = [...history].reverse().slice(0, 25);

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="current streak" value={current} />
        <Stat label="longest streak" value={longest} />
        <Stat label="official dives" value={official.length} />
        <Stat label="best official" value={best ?? "—"} />
        <Stat label="average official" value={avg ?? "—"} />
        <Stat label="total dives" value={history.length} />
      </section>

      <section className="panel p-4" aria-labelledby="tiers-h">
        <h2 id="tiers-h" className="mb-3 text-sm font-semibold text-muted">
          tier counts (all dives)
        </h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[...HAUL_ORDER, "miss" as const].map((t) => (
            <li key={t} className="flex items-center justify-between gap-2 text-sm">
              <TierBadge tier={t} showName />
              <span className="font-pixel text-xs">{counts.get(t) ?? 0}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel p-4" aria-labelledby="recent-h">
        <h2 id="recent-h" className="mb-3 text-sm font-semibold text-muted">
          recent dives
        </h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted">No dives logged yet.</p>
        ) : (
          <ul className="divide-y divide-white/10">
            {recent.map((h) => (
              <li key={h.attemptId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <span className="w-28 shrink-0">{modeLabel(h)}</span>
                <span className="font-pixel text-xs">{h.score}</span>
                <span aria-label={h.tiers.map((t) => (t === "miss" ? "miss" : TIERS[t].name)).join(", ")}>
                  {h.tiers.map((t, i) => (
                    <span key={i} aria-hidden>
                      {t === "miss" ? "⚫" : TIERS[t].emoji}
                    </span>
                  ))}
                </span>
                <span
                  className={`ml-auto rounded px-1.5 py-0.5 text-xs ${h.official ? "bg-cyan text-deep" : "bg-white/10"}`}
                >
                  {h.official ? "official" : "practice"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button type="button" className="btn btn-danger" onClick={() => setConfirm(true)}>
        Reset local stats
      </button>
      <ConfirmDialog
        open={confirm}
        message="Reset local stats? Your logbook, streaks and unlocked mascots on this device will be wiped."
        confirmLabel="Reset"
        cancelLabel="Keep them"
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          updateStore((s) => ({ ...s, history: [], selectedMascot: "jelly" }));
          setConfirm(false);
        }}
      />
    </div>
  );
}
