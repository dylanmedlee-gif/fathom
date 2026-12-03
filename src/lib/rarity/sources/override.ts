import { OVERRIDES_CSV, readSimpleCsv } from "../../data";
import { isTierId, type TierId } from "../../tiers";

/**
 * Absolute tier overrides from data/popularity/overrides.csv (promptId,answerId,tier).
 * Applied last by computeTiers (they cannot add or remove a pearl).
 */
export function loadOverrides(file: string = OVERRIDES_CSV): Map<string, Map<string, TierId>> {
  const out = new Map<string, Map<string, TierId>>();
  for (const row of readSimpleCsv(file)) {
    if (!row.promptId || !row.answerId || !isTierId(row.tier)) continue;
    if (!out.has(row.promptId)) out.set(row.promptId, new Map());
    out.get(row.promptId)!.set(row.answerId, row.tier);
  }
  return out;
}
