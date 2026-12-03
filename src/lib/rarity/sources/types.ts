import type { AnswerRecord, PromptRecord } from "../../types";

export interface PopularitySource {
  id: "wikipedia" | "google" | "manual" | "override";
  weight: number;
  /** returns a positive number (bigger = more popular) or null if unknown */
  getScore(answer: AnswerRecord, prompt: PromptRecord): Promise<number | null>;
}
