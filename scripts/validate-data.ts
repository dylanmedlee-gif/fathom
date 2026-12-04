import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, PROMPTS_DIR, readPromptFiles } from "../src/lib/data";
import { validatePrompts } from "../src/lib/validate";

/** Validates the main bank (data/prompts) and every pack under data/packs/<name>/prompts. */
const PACKS_DIR = path.join(DATA_DIR, "packs");
const sets: { label: string; dir: string; minPrompts: number }[] = [{ label: "main", dir: PROMPTS_DIR, minPrompts: 1 }];
if (fs.existsSync(PACKS_DIR)) {
  for (const name of fs.readdirSync(PACKS_DIR).sort()) {
    const dir = path.join(PACKS_DIR, name, "prompts");
    if (fs.existsSync(dir)) sets.push({ label: `pack "${name}"`, dir, minPrompts: 7 });
  }
}

let failed = false;
for (const set of sets) {
  const prompts = readPromptFiles(set.dir);
  const errors = validatePrompts(prompts);
  const rows = prompts.map(({ prompt: p }) => ({
    prompt: p.id,
    answers: p.answers?.length ?? 0,
    pearl: p.answers?.find((a) => a.pearl)?.name ?? "—",
    redHerrings: p.answers?.filter((a) => a.redHerring).map((a) => a.name).join(", ") || "—",
  }));
  console.log(`\n== ${set.label} (${path.relative(process.cwd(), set.dir)})`);
  console.table(rows);
  const total = rows.reduce((s, r) => s + r.answers, 0);
  console.log(`${prompts.length} prompts, ${total} answers`);
  if (prompts.length < set.minPrompts) {
    errors.push(`${set.label}: needs at least ${set.minPrompts} prompts (one full board), found ${prompts.length}`);
  }
  if (errors.length) {
    failed = true;
    console.error(`✗ ${errors.length} problem(s) in ${set.label}:`);
    for (const e of errors) console.error("  - " + e);
  } else {
    console.log(`✓ ${set.label} is valid`);
  }
}
if (failed) process.exit(1);
