import { normalizeBase, normalizeForms } from "./normalize";
import type { PromptRecord } from "./types";

export const MIN_ANSWERS = 40;
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Returns a list of human-readable errors (empty = valid). Spec §6.3. */
export function validatePrompts(prompts: { file: string; prompt: PromptRecord }[]): string[] {
  const errors: string[] = [];
  const seenPromptIds = new Map<string, string>();
  for (const { file, prompt: p } of prompts) {
    const where = `${file}`;
    if (!p.id || !KEBAB.test(p.id)) errors.push(`${where}: prompt id "${p.id}" must be kebab-case`);
    if (seenPromptIds.has(p.id)) errors.push(`${where}: duplicate prompt id "${p.id}" (also in ${seenPromptIds.get(p.id)})`);
    seenPromptIds.set(p.id, file);
    if (file !== `${p.id}.json`) errors.push(`${where}: file name should be ${p.id}.json`);
    if (!p.text || !p.text.trim()) errors.push(`${where}: empty prompt text`);
    else if (!/^Name an? /.test(p.text)) errors.push(`${where}: prompt text must start with "Name a" or "Name an"`);
    if (!p.category || !p.category.trim()) errors.push(`${where}: empty category`);
    if (p.notes !== undefined && !p.notes.trim()) errors.push(`${where}: notes is an empty string`);
    if (!Array.isArray(p.answers)) {
      errors.push(`${where}: answers must be an array`);
      continue;
    }
    if (p.answers.length < MIN_ANSWERS) errors.push(`${where}: only ${p.answers.length} answers (need ≥ ${MIN_ANSWERS})`);

    const ids = new Set<string>();
    const formOwner = new Map<string, string>();
    let pearls = 0;
    for (const a of p.answers) {
      const aw = `${where} › ${a.id || "(no id)"}`;
      if (!a.id || !KEBAB.test(a.id)) errors.push(`${aw}: answer id must be kebab-case`);
      if (ids.has(a.id)) errors.push(`${aw}: duplicate answer id`);
      ids.add(a.id);
      if (!a.name || !a.name.trim()) errors.push(`${aw}: empty name`);
      if (!Array.isArray(a.aliases)) errors.push(`${aw}: aliases must be an array`);
      if (a.wikiTitle !== undefined && !a.wikiTitle.trim()) errors.push(`${aw}: empty wikiTitle`);
      if (!Number.isInteger(a.manualPopularity) || a.manualPopularity < 1 || a.manualPopularity > 5)
        errors.push(`${aw}: manualPopularity must be an integer 1–5`);
      if (a.pearl) pearls++;
      const strings = [a.name, ...(a.aliases ?? [])];
      for (const s of strings) {
        if (typeof s !== "string" || !s.trim() || !normalizeBase(s)) {
          errors.push(`${aw}: empty name/alias "${s}"`);
          continue;
        }
        for (const f of normalizeForms(s)) {
          const owner = formOwner.get(f);
          if (owner && owner !== a.id) errors.push(`${aw}: "${s}" collides with answer "${owner}" (normalized "${f}")`);
          else formOwner.set(f, a.id);
        }
      }
    }
    if (pearls > 1) errors.push(`${where}: ${pearls} pearls (max 1)`);
  }
  return errors;
}
