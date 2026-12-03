import fs from "node:fs";
import path from "node:path";
import type { PromptRecord } from "./types";
import type { Schedule } from "./schedule";

// Read at runtime from the project root; next.config.ts ships data/ with the server bundle.
export const DATA_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "data");
export const PROMPTS_DIR = path.join(DATA_DIR, "prompts");
export const SCHEDULE_FILE = path.join(DATA_DIR, "schedule.json");
export const POPULARITY_FILE = path.join(DATA_DIR, "cache", "popularity.json");
export const PAGEVIEWS_CACHE_FILE = path.join(DATA_DIR, "cache", "pageviews.json");
export const GOOGLE_CSV = path.join(DATA_DIR, "popularity", "google.csv");
export const OVERRIDES_CSV = path.join(DATA_DIR, "popularity", "overrides.csv");

/** Reads every prompt file (no validation; see scripts/validate-data.ts). */
export function readPromptFiles(dir: string = PROMPTS_DIR): { file: string; prompt: PromptRecord }[] {
  if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) return [];
  return fs
    .readdirSync(/*turbopackIgnore: true*/ dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((file) => ({ file, prompt: JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ path.join(dir, file), "utf8")) as PromptRecord }));
}

export function readJsonIfExists<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8")) as T;
  } catch {
    return null;
  }
}

export function readSchedule(): Schedule | null {
  return readJsonIfExists<Schedule>(SCHEDULE_FILE);
}

/** Minimal CSV reader for simple, unquoted owner-maintained files. */
export function readSimpleCsv(file: string): Record<string, string>[] {
  if (!fs.existsSync(/*turbopackIgnore: true*/ file)) return [];
  const lines = fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  if (lines.length === 0) return [];
  const header = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(",").map((c) => c.trim());
    const row: Record<string, string> = {};
    header.forEach((h, i) => (row[h] = cells[i] ?? ""));
    return row;
  });
}
