import { RARITY_ALPHA, RARITY_K } from "../constants";
import type { TierId } from "../tiers";
import type { PromptRecord } from "../types";

export interface ComputeTiersOptions {
  overrides?: Map<string, TierId>;
  alpha?: number;
  k?: number;
}

/** Popularity -> expected share of players (spec §5.2). */
export function priorShares(
  prompt: PromptRecord,
  popularityByAnswer: Map<string, number>,
  alpha = RARITY_ALPHA,
): Map<string, number> {
  const weights = prompt.answers.map((a) => {
    const pop = popularityByAnswer.get(a.id) ?? manualPseudoScore(a.manualPopularity);
    return Math.pow(Math.max(pop, 1e-9), alpha);
  });
  const total = weights.reduce((s, w) => s + w, 0);
  const out = new Map<string, number>();
  prompt.answers.forEach((a, i) => out.set(a.id, total > 0 ? weights[i] / total : 1 / prompt.answers.length));
  return out;
}

/** Blend the prior with observed counts (spec §5.3). */
export function blendedShares(
  prompt: PromptRecord,
  prior: Map<string, number>,
  countsByAnswer: Map<string, number>,
  k = RARITY_K,
): Map<string, number> {
  let n = 0;
  for (const a of prompt.answers) n += Math.max(0, countsByAnswer.get(a.id) ?? 0);
  const out = new Map<string, number>();
  for (const a of prompt.answers) {
    const c = Math.max(0, countsByAnswer.get(a.id) ?? 0);
    out.set(a.id, (c + k * (prior.get(a.id) ?? 0)) / (n + k));
  }
  return out;
}

export function manualPseudoScore(manualPopularity: number): number {
  return Math.pow(10, 1 + manualPopularity);
}

/**
 * Spec §5.4. Cumulative-mass tiering of a prompt's answers.
 */
export function computeTiers(
  prompt: PromptRecord,
  popularityByAnswer: Map<string, number>,
  countsByAnswer: Map<string, number>,
  options: ComputeTiersOptions = {},
): Map<string, TierId> {
  const prior = priorShares(prompt, popularityByAnswer, options.alpha);
  const blended = blendedShares(prompt, prior, countsByAnswer, options.k);
  const sorted = [...prompt.answers].sort((a, b) => {
    const d = (blended.get(b.id) ?? 0) - (blended.get(a.id) ?? 0);
    return d !== 0 ? d : a.id.localeCompare(b.id);
  });

  const tierAt = (running: number): TierId => {
    if (running <= 0.5 + 1e-12) return "surface";
    if (running <= 0.8 + 1e-12) return "shoal";
    if (running <= 0.95 + 1e-12) return "reef";
    return "abyss";
  };

  // Walk down the list. Answers with identical blended share form a tie group and
  // share one tier: the tier the group's median member gets under the plain walk.
  // With no ties this is exactly "running total including this answer".
  const tiers = new Map<string, TierId>();
  let before = 0;
  for (let i = 0; i < sorted.length; ) {
    const share = blended.get(sorted[i].id) ?? 0;
    let j = i;
    while (j < sorted.length && Math.abs((blended.get(sorted[j].id) ?? 0) - share) < 1e-15) j++;
    const group = sorted.slice(i, j);
    const medianRank = Math.ceil(group.length / 2); // 1-based
    const t: TierId = i === 0 ? "surface" : tierAt(before + medianRank * share);
    for (const a of group) tiers.set(a.id, t);
    before += share * group.length;
    i = j;
  }

  for (const a of prompt.answers) {
    if (a.redHerring && tiers.get(a.id) !== "surface") tiers.set(a.id, "red_herring");
  }
  const pearlIds = new Set(prompt.answers.filter((a) => a.pearl).map((a) => a.id));
  for (const id of pearlIds) tiers.set(id, "pearl");

  if (options.overrides) {
    for (const [id, t] of options.overrides) {
      if (!tiers.has(id)) continue; // unknown answer
      if (pearlIds.has(id)) continue; // cannot remove a pearl
      if (t === "pearl") continue; // cannot add a pearl
      tiers.set(id, t);
    }
  }
  return tiers;
}
