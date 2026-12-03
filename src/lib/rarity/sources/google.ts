import { GOOGLE_CSV, readSimpleCsv } from "../../data";
import type { PopularitySource } from "./types";

/**
 * Optional Google popularity adapter. No Google endpoint is hardcoded: the owner
 * fills data/popularity/google.csv (promptId,answerId,score) from Google Trends or
 * Keyword Planner exports. Missing file -> null for everything.
 */
export function googleSource(file: string = GOOGLE_CSV, weight = 1.0): PopularitySource & { size: number } {
  const scores = new Map<string, number>();
  for (const row of readSimpleCsv(file)) {
    const n = Number(row.score);
    if (row.promptId && row.answerId && Number.isFinite(n) && n > 0) scores.set(`${row.promptId}/${row.answerId}`, n);
  }
  return {
    id: "google",
    weight,
    size: scores.size,
    async getScore(answer, prompt) {
      return scores.get(`${prompt.id}/${answer.id}`) ?? null;
    },
  };
}
