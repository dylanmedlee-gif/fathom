"use client";

import { TIERS, tierEmoji, type RoundTier } from "@/lib/tiers";
import { useStore } from "@/lib/client/storage";

export function tierName(t: RoundTier) {
  return t === "miss" ? "Miss" : TIERS[t].name;
}

/** Emoji badge in the tier colour. Colorblind mode always adds the tier name. */
export function TierBadge({ tier, showName, large }: { tier: RoundTier; showName?: boolean; large?: boolean }) {
  const { settings } = useStore();
  const named = showName || settings.colorblind;
  const color = `var(--tier-${tier})`;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 ${large ? "text-lg" : "text-sm"} ${
        tier === "pearl" ? "tier-pearl-glow" : ""
      }`}
      style={{ borderColor: color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}
      title={tierName(tier)}
    >
      <span aria-hidden>{tierEmoji(tier)}</span>
      {named ? (
        <span className={`font-pixel ${large ? "text-xs" : "text-[9px]"}`} style={{ color }}>
          {tierName(tier)}
        </span>
      ) : (
        <span className="sr-only">{tierName(tier)}</span>
      )}
    </span>
  );
}
