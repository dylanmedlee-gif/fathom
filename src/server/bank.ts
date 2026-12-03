import "server-only";
import { readJsonIfExists, readPromptFiles, readSchedule, POPULARITY_FILE } from "@/lib/data";
import { buildMatchIndex, type MatchIndex } from "@/lib/match";
import { manualPseudoScore } from "@/lib/rarity/computeTiers";
import { loadOverrides } from "@/lib/rarity/sources/override";
import { boardIndexForDay, extendSchedule, type Schedule } from "@/lib/schedule";
import type { TierId } from "@/lib/tiers";
import type { PromptRecord } from "@/lib/types";

interface Bank {
  prompts: Map<string, PromptRecord>;
  indexes: Map<string, MatchIndex>;
  popularity: Map<string, Map<string, number>>;
  overrides: Map<string, Map<string, TierId>>;
  schedule: Schedule;
}

let bank: Bank | null = null;

/** Loads prompt files, popularity cache, overrides and schedule once per process. */
export function getBank(): Bank {
  if (bank) return bank;
  const prompts = new Map(readPromptFiles().map(({ prompt }) => [prompt.id, prompt]));
  if (prompts.size === 0) throw new Error("No prompts found in data/prompts");
  const cache = readJsonIfExists<Record<string, Record<string, number>>>(POPULARITY_FILE) ?? {};
  const popularity = new Map<string, Map<string, number>>();
  for (const p of prompts.values()) {
    const m = new Map<string, number>();
    for (const a of p.answers) {
      const cached = cache[p.id]?.[a.id];
      // missing from the cache -> compute from manual on the fly
      m.set(a.id, cached && cached > 0 ? cached : manualPseudoScore(a.manualPopularity));
    }
    popularity.set(p.id, m);
  }
  const ids = [...prompts.keys()];
  const fileSchedule = readSchedule();
  // fall back to an in-memory schedule if build:schedule hasn't been run; drop unknown ids
  const schedule = fileSchedule ?? extendSchedule(null, ids);
  schedule.boards = schedule.boards.filter((b) => b.every((id) => prompts.has(id)));
  if (schedule.boards.length === 0) throw new Error("Schedule has no valid boards; run npm run build:schedule");
  bank = {
    prompts,
    indexes: new Map([...prompts.values()].map((p) => [p.id, buildMatchIndex(p)])),
    popularity,
    overrides: loadOverrides(),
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
