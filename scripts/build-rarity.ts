/**
 * npm run build:rarity
 * Fetches/refreshes popularity for every answer, writes data/cache/popularity.json
 * ({promptId: {answerId: pop}}) and prints a per-prompt tier preview.
 * Works with no network: falls back to manual popularity and prints a warning.
 */
import fs from "node:fs";
import path from "node:path";
import { POPULARITY_FILE, readPromptFiles } from "../src/lib/data";
import { computeTiers } from "../src/lib/rarity/computeTiers";
import { popularityFor } from "../src/lib/rarity/combine";
import { googleSource } from "../src/lib/rarity/sources/google";
import { manualSource } from "../src/lib/rarity/sources/manual";
import { loadOverrides } from "../src/lib/rarity/sources/override";
import type { PopularitySource } from "../src/lib/rarity/sources/types";
import { WikipediaSource } from "../src/lib/rarity/sources/wikipedia";
import { HAUL_ORDER, TIERS, type TierId } from "../src/lib/tiers";

async function main() {
  const offlineFlag = process.argv.includes("--offline") || process.env.FATHOM_OFFLINE === "1";
  const prompts = readPromptFiles().map((p) => p.prompt);
  if (prompts.length === 0) throw new Error("no prompts in data/prompts");
  const allAnswers = prompts.flatMap((p) => p.answers);

  const wiki = new WikipediaSource();
  if (offlineFlag) wiki.online = false;
  else await wiki.probe();
  if (!wiki.online) {
    console.warn("⚠  Wikipedia is unreachable (or --offline). Using cached pageviews where present, else manual popularity only.");
  } else {
    console.log(`Resolving ${new Set(allAnswers.map((a) => a.wikiTitle).filter(Boolean)).size} Wikipedia titles…`);
    await wiki.prepare(allAnswers);
  }

  const google = googleSource();
  const sources: PopularitySource[] = [wiki, manualSource()];
  if (google.size > 0) {
    sources.push(google);
    console.log(`Google popularity CSV: ${google.size} rows`);
  } else {
    console.log("Google popularity CSV not found or empty (data/popularity/google.csv): skipping.");
  }

  const out: Record<string, Record<string, number>> = {};
  let fromWiki = 0;
  for (const prompt of prompts) {
    const per = await Promise.all(prompt.answers.map((a) => popularityFor(a, prompt, sources)));
    out[prompt.id] = {};
    prompt.answers.forEach((a, i) => {
      const { pop, bySource } = per[i];
      if (bySource.wikipedia != null) fromWiki++;
      out[prompt.id][a.id] = Math.round((pop ?? 0) * 100) / 100;
    });
  }
  if (wiki.online) wiki.saveCache();

  fs.mkdirSync(path.dirname(POPULARITY_FILE), { recursive: true });
  fs.writeFileSync(POPULARITY_FILE, JSON.stringify(out, null, 1) + "\n");

  const overrides = loadOverrides();
  const rows = prompts.map((prompt) => {
    const pops = new Map(Object.entries(out[prompt.id]));
    const tiers = computeTiers(prompt, pops, new Map(), { overrides: overrides.get(prompt.id) });
    const counts: Record<TierId, number> = { surface: 0, red_herring: 0, shoal: 0, reef: 0, abyss: 0, pearl: 0 };
    for (const t of tiers.values()) counts[t]++;
    const surfaceNames = prompt.answers.filter((a) => tiers.get(a.id) === "surface").map((a) => a.name);
    return {
      prompt: prompt.id,
      ...Object.fromEntries(HAUL_ORDER.slice().reverse().map((t) => [TIERS[t].name, counts[t]])),
      surfaceExamples: surfaceNames.slice(0, 4).join(", "),
    };
  });
  console.table(rows);
  for (const w of wiki.warnings.slice(0, 50)) console.warn("  · " + w);
  if (wiki.warnings.length > 50) console.warn(`  · …and ${wiki.warnings.length - 50} more warnings`);
  console.log(
    `Wrote ${path.relative(process.cwd(), POPULARITY_FILE)}: ${allAnswers.length} answers, ${fromWiki} with Wikipedia data.`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
