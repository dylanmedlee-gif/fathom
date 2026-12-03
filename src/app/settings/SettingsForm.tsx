"use client";

import { MASCOT_UNLOCKS, computeStreaks, unlockedMascots } from "@/lib/progress";
import { setSettings, updateStore, useHydrated, useStore, type Settings } from "@/lib/client/storage";
import { Jelly } from "@/components/Jelly";

type BoolKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];

const TOGGLES: { key: BoolKey; label: string; hint: string }[] = [
  { key: "sound", label: "Sound", hint: "Tiny synthesized bloops and chimes." },
  { key: "corrections", label: "Answer corrections", hint: "Suggest the answer you probably meant when you make a typo." },
  { key: "clearRejected", label: "Clear rejected entries", hint: "Empty the box after “No echo”." },
  { key: "colorblind", label: "Colorblind mode", hint: "High-separation tier colours, tier names always shown." },
  { key: "lowPower", label: "Low-power mode", hint: "No drifting marine snow." },
  { key: "includeLink", label: "Include link in share text", hint: "Adds the site address as a third line." },
];

export function SettingsForm() {
  const hydrated = useHydrated();
  const store = useStore();
  if (!hydrated) return <p className="text-muted">Loading…</p>;
  const s = store.settings;
  const { longest } = computeStreaks(store.history, "1970-01-01");
  const unlocked = new Set(unlockedMascots(longest));

  return (
    <div className="space-y-6">
      <section className="panel divide-y divide-white/10">
        {TOGGLES.map((t) => (
          <label key={t.key} className="flex cursor-pointer items-center justify-between gap-4 p-4">
            <span>
              <span className="block font-semibold">{t.label}</span>
              <span className="block text-sm text-muted">{t.hint}</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              className="h-5 w-5 shrink-0 accent-[#3be8d0]"
              checked={s[t.key]}
              onChange={(e) => setSettings({ [t.key]: e.target.checked })}
            />
          </label>
        ))}
        <label className="flex items-center justify-between gap-4 p-4">
          <span>
            <span className="block font-semibold">Reduced motion</span>
            <span className="block text-sm text-muted">No sinking animation; depth changes instantly.</span>
          </span>
          <select
            className="rounded border border-white/20 bg-deep px-2 py-1.5 text-sm"
            value={s.reducedMotion === null ? "system" : s.reducedMotion ? "on" : "off"}
            onChange={(e) =>
              setSettings({ reducedMotion: e.target.value === "system" ? null : e.target.value === "on" })
            }
          >
            <option value="system">Follow system</option>
            <option value="on">On</option>
            <option value="off">Off</option>
          </select>
        </label>
      </section>

      <section className="panel p-4" aria-labelledby="mascot-h">
        <h2 id="mascot-h" className="mb-1 font-semibold">
          Mascot
        </h2>
        <p className="mb-3 text-sm text-muted">Longer daily streaks unlock new jellies. Longest streak: {longest}.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5" role="radiogroup" aria-label="Mascot variant">
          {MASCOT_UNLOCKS.map((m) => {
            const open = unlocked.has(m.id);
            const selected = store.selectedMascot === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={!open}
                onClick={() => updateStore((st) => ({ ...st, selectedMascot: m.id }))}
                className={`flex flex-col items-center rounded-lg border p-3 text-xs ${
                  selected ? "border-cyan bg-cyan/10" : "border-white/15"
                } ${open ? "" : "cursor-not-allowed opacity-40 grayscale"}`}
              >
                <Jelly variant={m.id} size={48} bob={false} />
                <span className="mt-2 font-semibold">{m.name}</span>
                <span className="text-muted">{open ? (selected ? "selected" : "unlocked") : `${m.streak}-day streak`}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
