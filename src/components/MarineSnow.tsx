"use client";

import { prefersReducedMotion, useHydrated, useStore } from "@/lib/client/storage";

// fixed pseudo-random layout so server and client agree
const DOTS = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 2 + (i % 3),
  duration: 22 + ((i * 7) % 18),
  delay: -((i * 13) % 30),
}));

export function MarineSnow() {
  const hydrated = useHydrated();
  const { settings } = useStore();
  if (!hydrated || settings.lowPower || prefersReducedMotion(settings)) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {DOTS.map((d, i) => (
        <span
          key={i}
          className="snow-dot"
          style={{
            left: `${d.left}%`,
            width: d.size,
            height: d.size,
            animationDuration: `${d.duration}s`,
            animationDelay: `${d.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
