"use client";

import { Jelly } from "./Jelly";
import type { MascotId } from "@/lib/progress";

export const MAX_DEPTH = 7000;

export const ZONES = [
  { name: "Sunlight", from: 0, to: 200, color: "#0b5566" },
  { name: "Twilight", from: 200, to: 1000, color: "#08404d" },
  { name: "Midnight", from: 1000, to: 4000, color: "#042630" },
  { name: "Abyssal", from: 4000, to: 6000, color: "#02141b" },
  { name: "Hadal", from: 6000, to: 7000, color: "#00070b" },
] as const;

/** Generic real-world reference depths (rounded). */
export const LANDMARKS = [
  { depth: 330, label: "deepest scuba dives ≈ 330 m" },
  { depth: 2000, label: "sperm whales reach ≈ 2,000 m" },
  { depth: 3700, label: "average ocean depth ≈ 3,700 m" },
  { depth: 7000, label: "trench floor 7,000 m" },
];

export function zoneFor(depth: number) {
  return ZONES.find((z) => depth < z.to) ?? ZONES[ZONES.length - 1];
}

const pct = (d: number) => `${(Math.min(Math.max(d, 0), MAX_DEPTH) / MAX_DEPTH) * 100}%`;

export function DepthColumn({
  depth,
  mascot,
  reducedMotion,
}: {
  depth: number;
  mascot: MascotId;
  reducedMotion: boolean;
}) {
  const transition = reducedMotion ? "none" : "top 600ms ease";
  const zone = zoneFor(depth);
  return (
    <>
      {/* desktop: vertical gauge on the right */}
      <aside
        aria-label={`Depth gauge: ${depth.toLocaleString("en-US")} metres, ${zone.name} zone`}
        className="sticky top-20 hidden h-[calc(100vh-7rem)] min-h-[420px] w-56 shrink-0 md:block"
      >
        <div className="relative h-full overflow-hidden rounded-xl border border-[rgb(127_163_168/0.25)]">
          {ZONES.map((z) => (
            <div
              key={z.name}
              className="absolute inset-x-0 flex items-end justify-end px-2 pb-0.5 text-[10px] uppercase tracking-wider text-muted"
              style={{ top: pct(z.from), height: `calc(${pct(z.to)} - ${pct(z.from)})`, background: z.color }}
            >
              {z.to - z.from >= 800 ? z.name : null}
            </div>
          ))}
          {LANDMARKS.map((l) => (
            <div
              key={l.depth}
              className="absolute left-0 right-0 border-t border-dashed border-[rgb(127_163_168/0.35)]"
              style={{ top: pct(l.depth === MAX_DEPTH ? MAX_DEPTH - 1 : l.depth) }}
            >
              <span
                className={`absolute left-12 text-[10px] leading-tight text-muted ${
                  l.depth === MAX_DEPTH ? "-translate-y-full pb-0.5" : "pt-0.5"
                }`}
              >
                {l.label}
              </span>
            </div>
          ))}
          <div
            className="absolute left-1 -translate-y-1/2"
            style={{ top: `clamp(22px, ${pct(depth)}, calc(100% - 22px))`, transition }}
          >
            <Jelly variant={mascot} size={40} bob={!reducedMotion} />
          </div>
        </div>
        <p className="mt-2 text-center text-xs text-muted">
          <span className="font-pixel text-pearl">{depth.toLocaleString("en-US")} m</span> · {zone.name}
        </p>
      </aside>

      {/* mobile: compact horizontal sheet at the bottom of the page */}
      <div className="mt-6 md:hidden" aria-hidden>
        <div className="relative h-10 overflow-hidden rounded-lg border border-[rgb(127_163_168/0.25)]">
          {ZONES.map((z) => (
            <div
              key={z.name}
              className="absolute inset-y-0"
              style={{ left: pct(z.from), width: `calc(${pct(z.to)} - ${pct(z.from)})`, background: z.color }}
            />
          ))}
          <div
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ left: pct(depth), transition: reducedMotion ? "none" : "left 600ms ease" }}
          >
            <Jelly variant={mascot} size={28} bob={false} />
          </div>
        </div>
        <p className="mt-1 text-center text-xs text-muted">
          <span className="font-pixel text-pearl">{depth.toLocaleString("en-US")} m</span> · {zone.name} zone ·
          trench floor 7,000 m
        </p>
      </div>
    </>
  );
}
