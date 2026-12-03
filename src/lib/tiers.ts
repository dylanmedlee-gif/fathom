import { METRES_PER_POINT } from "./constants";

export type TierId = "surface" | "red_herring" | "shoal" | "reef" | "abyss" | "pearl";
export type RoundTier = TierId | "miss";

export interface TierInfo {
  id: TierId;
  name: string;
  points: number;
  emoji: string;
  blurb: string;
}

export const TIERS: Record<TierId, TierInfo> = {
  surface: { id: "surface", name: "Surface", points: 10, emoji: "🌊", blurb: "Everybody's first thought." },
  red_herring: {
    id: "red_herring",
    name: "Red Herring",
    points: 15,
    emoji: "🎣",
    blurb: "Famous for being obscure. So everyone says it.",
  },
  shoal: { id: "shoal", name: "Shoal", points: 30, emoji: "🐠", blurb: "Solid pick. You've got company." },
  reef: { id: "reef", name: "Reef", points: 60, emoji: "🪸", blurb: "Genuinely uncommon. Nice." },
  abyss: { id: "abyss", name: "Abyss", points: 85, emoji: "🐙", blurb: "Real obscurity. Almost nobody goes here." },
  pearl: { id: "pearl", name: "Pearl", points: 100, emoji: "🦪", blurb: "The hidden pearl. Perfect find." },
};

export const MISS_EMOJI = "⚫";

/** Display/sort order for The Haul: rarest first. */
export const HAUL_ORDER: TierId[] = ["pearl", "abyss", "reef", "shoal", "red_herring", "surface"];

export const TIER_IDS = Object.keys(TIERS) as TierId[];

export function isTierId(x: unknown): x is TierId {
  return typeof x === "string" && x in TIERS;
}

export function tierEmoji(t: RoundTier | null | undefined): string {
  if (!t || t === "miss") return MISS_EMOJI;
  return TIERS[t].emoji;
}

export function pointsFor(t: RoundTier | null | undefined): number {
  if (!t || t === "miss") return 0;
  return TIERS[t].points;
}

export function depthFor(points: number): number {
  return points * METRES_PER_POINT;
}

export interface Verdict {
  min: number;
  max: number;
  label: string;
  text: string;
}

export const VERDICTS: Verdict[] = [
  { min: 0, max: 150, label: "0–150", text: "Shallows. Plenty of ocean below." },
  { min: 151, max: 250, label: "151–250", text: "Shoal-bound. Safe in the crowd." },
  { min: 251, max: 350, label: "251–350", text: "Reef runner. Past the light line." },
  { min: 351, max: 449, label: "351–449", text: "Abyss walker. Almost nobody gets here." },
  { min: 450, max: Infinity, label: "450+", text: "Pearl diver. Absurdly deep." },
];

export function verdictIndex(total: number): number {
  const i = VERDICTS.findIndex((v) => total >= v.min && total <= v.max);
  return i === -1 ? 0 : i;
}
