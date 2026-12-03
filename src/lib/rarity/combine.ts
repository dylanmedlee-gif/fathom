import type { AnswerRecord, PromptRecord } from "../types";
import type { PopularitySource } from "./sources/types";

/**
 * Weighted mean of log10 scores across sources that returned a value; returns
 * 10 ** meanLog. Spec §5.1. Returns null only if no source knew the answer.
 */
export function combineScores(scores: { score: number | null; weight: number }[]): number | null {
  let wsum = 0;
  let lsum = 0;
  for (const { score, weight } of scores) {
    if (score === null || !(score > 0) || !(weight > 0)) continue;
    wsum += weight;
    lsum += weight * Math.log10(score);
  }
  return wsum > 0 ? Math.pow(10, lsum / wsum) : null;
}

export async function popularityFor(
  answer: AnswerRecord,
  prompt: PromptRecord,
  sources: PopularitySource[],
): Promise<{ pop: number | null; bySource: Record<string, number | null> }> {
  const bySource: Record<string, number | null> = {};
  const scores: { score: number | null; weight: number }[] = [];
  for (const s of sources) {
    const score = await s.getScore(answer, prompt);
    bySource[s.id] = score;
    scores.push({ score, weight: s.weight });
  }
  return { pop: combineScores(scores), bySource };
}
