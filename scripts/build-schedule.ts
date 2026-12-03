/**
 * npm run build:schedule
 * Deterministic seeded schedule of daily boards (7 prompts each). Existing boards
 * are never rewritten; new prompts are appended as new boards.
 */
import fs from "node:fs";
import path from "node:path";
import { readPromptFiles, readSchedule, SCHEDULE_FILE } from "../src/lib/data";
import { extendSchedule } from "../src/lib/schedule";

const ids = readPromptFiles().map((p) => p.prompt.id);
if (ids.length < 7) {
  console.error(`need at least 7 prompts, found ${ids.length}`);
  process.exit(1);
}
const before = readSchedule();
const next = extendSchedule(before, ids);
fs.writeFileSync(SCHEDULE_FILE, JSON.stringify(next, null, 2) + "\n");
const added = next.boards.length - (before?.boards.length ?? 0);
console.log(
  `${path.relative(process.cwd(), SCHEDULE_FILE)}: ${next.boards.length} boards (${added} new) from ${ids.length} prompts.`,
);
