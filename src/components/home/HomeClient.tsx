"use client";

import Link from "next/link";
import { computeStreaks } from "@/lib/progress";
import { useHydrated, useStore } from "@/lib/client/storage";
import { modeLabel } from "@/lib/client/types";
import { Jelly } from "../Jelly";
import { Countdown } from "../Countdown";
import { HowToPlayShort } from "../HowToPlayShort";

export function HomeClient({ dayNumber, date, resetsAt }: { dayNumber: number; date: string; resetsAt: string }) {
  const hydrated = useHydrated();
  const store = useStore();
  const { current } = computeStreaks(store.history, date);
  const doneToday = store.history.some((h) => h.mode === "daily" && h.date === date);
  const ip = hydrated ? store.inProgress : null;

  return (
    <main id="main" className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center px-4 py-10 text-center">
      <Jelly variant={store.selectedMascot} size={96} className="mb-4" />
      <h1 className="font-pixel text-3xl tracking-widest text-cyan sm:text-4xl">FATHOM</h1>
      <p className="font-pixel mt-3 text-[10px] text-pearl">the daily dive</p>
      <p className="mt-4 text-sm text-muted">7 prompts · 25 seconds each · rarer answers sink deeper</p>

      <div className="panel mt-8 flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
        <div>
          <p className="text-xs text-muted">today</p>
          <p className="font-pixel text-sm" data-testid="today-dive">
            Dive #{dayNumber}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-right">
            <p className="text-xs text-muted">streak</p>
            <p className="font-pixel text-sm">{hydrated ? current : 0}</p>
          </div>
          <Jelly variant={store.selectedMascot} size={32} bob={false} />
        </div>
      </div>

      {ip && (
        <Link href={`/dive?attempt=${ip.attemptId}`} className="btn mt-6 w-full">
          Resume {modeLabel(ip)} · prompt {ip.roundIndex + 1}/7
        </Link>
      )}

      <Link href="/dive?mode=daily" className="btn btn-primary mt-6 w-full py-4 text-lg" data-testid="begin">
        {hydrated && doneToday ? "Dive again" : "▼ Begin descent ▼"}
      </Link>

      <div className="mt-4 grid w-full grid-cols-2 gap-3 sm:grid-cols-3">
        <Link href="/dive?mode=endless" className="btn">
          ∞ Endless
        </Link>
        <Link href="/archive" className="btn">
          Archive
        </Link>
        <Link href="/stats" className="btn">
          Stats
        </Link>
        <Link href="/settings" className="btn">
          Settings
        </Link>
        <Link href="/how-to-play" className="btn col-span-2 sm:col-span-2">
          How to play
        </Link>
      </div>

      <details className="panel mt-6 w-full p-4 text-left">
        <summary className="cursor-pointer text-sm font-semibold">How to play</summary>
        <div className="mt-3">
          <HowToPlayShort />
        </div>
      </details>

      <p className="mt-8 text-sm text-muted">
        next board in <Countdown resetsAt={resetsAt} />
      </p>
    </main>
  );
}
