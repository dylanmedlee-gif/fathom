import { readPromptFiles } from "../src/lib/data";
import { validatePrompts } from "../src/lib/validate";

const prompts = readPromptFiles();
const errors = validatePrompts(prompts);

const rows = prompts.map(({ prompt: p }) => ({
  prompt: p.id,
  answers: p.answers?.length ?? 0,
  pearl: p.answers?.find((a) => a.pearl)?.name ?? "—",
  redHerrings: p.answers?.filter((a) => a.redHerring).map((a) => a.name).join(", ") || "—",
}));
console.table(rows);
const total = rows.reduce((s, r) => s + r.answers, 0);
console.log(`${prompts.length} prompts, ${total} answers`);

if (prompts.length === 0) errors.push("no prompt files found in data/prompts");
if (errors.length) {
  console.error(`\n✗ ${errors.length} problem(s):`);
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log("✓ data is valid");
