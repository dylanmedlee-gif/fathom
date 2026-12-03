/**
 * Answer normalization (spec §7.1). Used for both player input and data.
 */
export function normalizeBase(input: string): string {
  let s = input.normalize("NFKD").replace(/\p{M}+/gu, "");
  s = s.toLowerCase();
  s = s.replace(/&/g, " and ");
  // keep "C++"/"C#"/"F#" distinguishable from "C"/"F" before symbols are stripped
  s = s.replace(/\+/g, " plus ").replace(/#/g, " sharp ");
  // keep letters, digits and spaces only
  s = s.replace(/[^\p{L}\p{N}\s]+/gu, "");
  s = s.replace(/\s+/g, " ").trim();
  s = s.replace(/^(the|a|an) /, "");
  return s;
}

/**
 * Singular variants: strip a trailing "es" or "s" from the final word when that
 * word is longer than 3 letters. Both strips are produced ("horses" -> "horse",
 * "boxes" -> "box") because English plurals need either.
 */
export function singularForms(base: string): string[] {
  if (!base) return [];
  const idx = base.lastIndexOf(" ");
  const head = idx === -1 ? "" : base.slice(0, idx + 1);
  const last = idx === -1 ? base : base.slice(idx + 1);
  const out: string[] = [];
  if (last.length > 3 && last.endsWith("s") && !last.endsWith("ss")) {
    out.push(head + last.slice(0, -1));
    if (last.endsWith("es") && last.length > 4) out.push(head + last.slice(0, -2));
  }
  return out;
}

/** All forms a string can match on: the base form plus its singular variants. */
export function normalizeForms(input: string): string[] {
  const base = normalizeBase(input);
  if (!base) return [];
  return Array.from(new Set([base, ...singularForms(base)]));
}
