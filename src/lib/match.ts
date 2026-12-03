import { normalizeBase, normalizeForms } from "./normalize";
import type { AnswerRecord, PromptRecord } from "./types";
import type { TierId } from "./tiers";

/**
 * Optimal-string-alignment Damerau–Levenshtein distance (adjacent transpositions
 * count as one edit). Stops early once the distance exceeds `max`.
 */
export function damerauLevenshtein(a: string, b: string, max = Infinity): number {
  const n = a.length;
  const m = b.length;
  if (Math.abs(n - m) > max) return max + 1;
  if (n === 0) return m;
  if (m === 0) return n;
  let prevPrev = new Array<number>(m + 1).fill(0);
  let prev = new Array<number>(m + 1);
  let cur = new Array<number>(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prevPrev[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [prevPrev, prev, cur] = [prev, cur, prevPrev];
  }
  return prev[m];
}

export interface MatchIndex {
  prompt: PromptRecord;
  /** normalized form -> answer id */
  exact: Map<string, string>;
  /** fuzzy candidates: base forms of names and aliases */
  candidates: { form: string; answerId: string }[];
  byId: Map<string, AnswerRecord>;
}

export function answerForms(a: AnswerRecord): string[] {
  const forms = new Set<string>();
  for (const s of [a.name, ...a.aliases]) for (const f of normalizeForms(s)) forms.add(f);
  return [...forms];
}

export function buildMatchIndex(prompt: PromptRecord): MatchIndex {
  const exact = new Map<string, string>();
  const candidates: { form: string; answerId: string }[] = [];
  const byId = new Map<string, AnswerRecord>();
  for (const a of prompt.answers) {
    byId.set(a.id, a);
    for (const f of answerForms(a)) if (!exact.has(f)) exact.set(f, a.id);
    const bases = new Set([a.name, ...a.aliases].map(normalizeBase).filter(Boolean));
    for (const form of bases) candidates.push({ form, answerId: a.id });
  }
  return { prompt, exact, candidates, byId };
}

export type MatchResult =
  | { kind: "exact"; answerId: string }
  | { kind: "fuzzy"; answerId: string; distance: number }
  | { kind: "none" };

/** Maximum edit distance allowed for a fuzzy match against a candidate form. */
export function allowedDistance(candidateLength: number, tier: TierId | undefined): number {
  if (candidateLength < 5) return 0; // no fuzzy matching for short answers
  const base = candidateLength <= 8 ? 1 : 2;
  if (tier === "abyss" || tier === "pearl") return Math.min(base, 1);
  return base;
}

/**
 * Spec §7.2: exact match first, then a deliberately strict fuzzy match.
 * `tiers` and `popularity` are used for the abyss/pearl rule and tie-breaks.
 */
export function matchAnswer(
  index: MatchIndex,
  rawInput: string,
  tiers: Map<string, TierId>,
  popularity: Map<string, number>,
): MatchResult {
  const forms = normalizeForms(rawInput);
  if (forms.length === 0) return { kind: "none" };
  for (const f of forms) {
    const id = index.exact.get(f);
    if (id) return { kind: "exact", answerId: id };
  }
  const input = forms[0];
  if (input.length < 5) return { kind: "none" };

  let best: { answerId: string; distance: number; pop: number } | null = null;
  for (const c of index.candidates) {
    if (c.form[0] !== input[0]) continue; // first character must match
    const allowed = allowedDistance(c.form.length, tiers.get(c.answerId));
    if (allowed <= 0) continue;
    // compare against the input and its singular forms; keep the closest
    let d = Infinity;
    for (const f of forms) d = Math.min(d, damerauLevenshtein(f, c.form, allowed));
    if (d === 0 || d > allowed) continue;
    const pop = popularity.get(c.answerId) ?? 0;
    if (!best || d < best.distance || (d === best.distance && pop > best.pop)) {
      best = { answerId: c.answerId, distance: d, pop };
    }
  }
  return best ? { kind: "fuzzy", answerId: best.answerId, distance: best.distance } : { kind: "none" };
}
