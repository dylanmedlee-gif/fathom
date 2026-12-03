/** Browser version of src/server/bank.ts: same exports, data comes from data.json loaded at boot. */
import { buildMatchIndex, type MatchIndex } from "@/lib/match";
import { manualPseudoScore } from "@/lib/rarity/computeTiers";
import { boardIndexForDay, type Schedule } from "@/lib/schedule";
import type { TierId } from "@/lib/tiers";
import type { PromptRecord } from "@/lib/types";

export interface StandaloneData {
  prompts: PromptRecord[];
  schedule: Schedule;
  popularity: Record<string, Record<string, number>>;
  overrides: Record<string, Record<string, TierId>>;
}

interface Bank {
  prompts: Map<string, PromptRecord>;
  indexes: Map<string, MatchIndex>;
  popularity: Map<string, Map<string, number>>;
  overrides: Map<string, Map<string, TierId>>;
  schedule: Schedule;
}

let data: StandaloneData | null = null;
let bank: Bank | null = null;

export function setBankData(d: StandaloneData) {
  data = d;
  bank = null;
}

export function getBank(): Bank {
  if (bank) return bank;
  if (!data) throw new Error("game data not loaded");
  const prompts = new Map(data.prompts.map((p) => [p.id, p]));
  const popularity = new Map<string, Map<string, number>>();
  for (const p of prompts.values()) {
    const cached = data.popularity[p.id] ?? {};
    popularity.set(
      p.id,
      new Map(p.answers.map((a) => [a.id, cached[a.id] > 0 ? cached[a.id] : manualPseudoScore(a.manualPopularity)])),
    );
  }
  const schedule = { ...data.schedule, boards: data.schedule.boards.filter((b) => b.every((id) => prompts.has(id))) };
  bank = {
    prompts,
    indexes: new Map([...prompts.values()].map((p) => [p.id, buildMatchIndex(p)])),
    popularity,
    overrides: new Map(Object.entries(data.overrides).map(([k, v]) => [k, new Map(Object.entries(v))])),
    schedule,
  };
  return bank;
}

export function getPrompt(id: string): PromptRecord {
  const p = getBank().prompts.get(id);
  if (!p) throw new Error(`Unknown prompt ${id}`);
  return p;
}

export function boardForDay(dayNumber: number): string[] {
  const { schedule } = getBank();
  return schedule.boards[boardIndexForDay(dayNumber, schedule.boards.length)];
}
