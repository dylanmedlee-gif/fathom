import { manualPseudoScore } from "../computeTiers";
import type { PopularitySource } from "./types";

/** Always present. manualPopularity 1..5 -> 10^(1+p): 1 -> 100, 5 -> 1,000,000. */
export function manualSource(weight = 0.5): PopularitySource {
  return {
    id: "manual",
    weight,
    async getScore(answer) {
      const p = answer.manualPopularity;
      return Number.isFinite(p) ? manualPseudoScore(p) : null;
    },
  };
}
