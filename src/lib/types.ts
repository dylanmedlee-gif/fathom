import type { TierId } from "./tiers";

export interface AnswerRecord {
  id: string;
  name: string;
  aliases: string[];
  wikiTitle?: string;
  manualPopularity: number; // 1..5
  redHerring?: boolean;
  pearl?: boolean;
}

export interface PromptRecord {
  id: string;
  text: string;
  category: string;
  notes?: string;
  showNotes?: boolean;
  answers: AnswerRecord[];
}

export type DiveMode = "daily" | "archive" | "endless";

export type TierMap = Map<string, TierId>;
