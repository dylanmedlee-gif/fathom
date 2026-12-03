import { describe, expect, it } from "vitest";
import { blendedShares, computeTiers, priorShares } from "@/lib/rarity/computeTiers";
import { combineScores } from "@/lib/rarity/combine";
import { VERDICTS, verdictIndex, TIERS } from "@/lib/tiers";
import { ans, prompt } from "./helpers";

/** Build a prompt whose prior shares are exactly the given numbers (alpha = 1). */
function withShares(shares: number[], flags: Record<number, { redHerring?: boolean; pearl?: boolean }> = {}) {
  const answers = shares.map((_, i) => ans(`a${i}`, flags[i] ?? {}));
  const pops = new Map(shares.map((s, i) => [`a${i}`, s * 1000]));
  return { p: prompt(answers), pops };
}

describe("tier table", () => {
  it("has the exact points", () => {
    expect([TIERS.surface, TIERS.red_herring, TIERS.shoal, TIERS.reef, TIERS.abyss, TIERS.pearl].map((t) => t.points)).toEqual([
      10, 15, 30, 60, 85, 100,
    ]);
  });
  it("maps totals to verdict bands", () => {
    expect(VERDICTS[verdictIndex(0)].text).toMatch(/^Shallows/);
    expect(verdictIndex(150)).toBe(0);
    expect(verdictIndex(151)).toBe(1);
    expect(verdictIndex(250)).toBe(1);
    expect(verdictIndex(251)).toBe(2);
    expect(verdictIndex(350)).toBe(2);
    expect(verdictIndex(351)).toBe(3);
    expect(verdictIndex(449)).toBe(3);
    expect(verdictIndex(450)).toBe(4);
    expect(verdictIndex(700)).toBe(4);
  });
});

describe("combineScores", () => {
  it("takes the weighted mean of log10 scores", () => {
    expect(combineScores([{ score: 100, weight: 1 }, { score: 10000, weight: 1 }])).toBeCloseTo(1000);
    expect(combineScores([{ score: 100, weight: 0.5 }])).toBeCloseTo(100);
    expect(combineScores([{ score: null, weight: 1 }, { score: 1e6, weight: 0.5 }])).toBeCloseTo(1e6);
    expect(combineScores([{ score: null, weight: 1 }])).toBeNull();
  });
});

describe("computeTiers: cumulative mass", () => {
  const opts = { alpha: 1 };
  it("applies the 0.50 / 0.80 / 0.95 thresholds", () => {
    // running: .30 .50 | .65 .80 | .90 .95 | .98 1.0
    const { p, pops } = withShares([0.3, 0.2, 0.15, 0.15, 0.1, 0.05, 0.03, 0.02].map((x, i) => x + i * 1e-9));
    const t = computeTiers(p, pops, new Map(), opts);
    expect([...p.answers.map((a) => t.get(a.id))]).toEqual([
      "surface",
      "surface",
      "shoal",
      "shoal",
      "reef",
      "reef",
      "abyss",
      "abyss",
    ]);
  });
  it("always makes the single most popular answer surface", () => {
    const { p, pops } = withShares([0.9, 0.06, 0.04]);
    const t = computeTiers(p, pops, new Map(), opts);
    expect(t.get("a0")).toBe("surface");
    expect(t.get("a1")).toBe("abyss"); // running total .96 > .95
  });
  it("gives tied answers the same tier", () => {
    const { p, pops } = withShares([0.25, 0.25, 0.25, 0.25]);
    const t = computeTiers(p, pops, new Map(), opts);
    expect(new Set(t.values())).toEqual(new Set(["surface"]));
  });
});

describe("computeTiers: flags and overrides", () => {
  const opts = { alpha: 1 };
  const base = [0.4, 0.2, 0.2, 0.1, 0.06, 0.04].map((x, i) => x - i * 1e-9);
  it("red herrings become red_herring unless they would be surface", () => {
    const { p, pops } = withShares(base, { 0: { redHerring: true }, 3: { redHerring: true } });
    const t = computeTiers(p, pops, new Map(), opts);
    expect(t.get("a0")).toBe("surface");
    expect(t.get("a3")).toBe("red_herring");
  });
  it("the pearl is always pearl, whatever its share", () => {
    const { p, pops } = withShares(base, { 1: { pearl: true } });
    expect(computeTiers(p, pops, new Map(), opts).get("a1")).toBe("pearl");
  });
  it("applies overrides last but cannot add or remove a pearl", () => {
    const { p, pops } = withShares(base, { 5: { pearl: true } });
    const overrides = new Map([
      ["a4", "surface" as const],
      ["a5", "abyss" as const],
      ["a3", "pearl" as const],
      ["a0", "reef" as const],
    ]);
    const t = computeTiers(p, pops, new Map(), { ...opts, overrides });
    expect(t.get("a4")).toBe("surface");
    expect(t.get("a0")).toBe("reef");
    expect(t.get("a5")).toBe("pearl");
    expect(t.get("a3")).not.toBe("pearl");
  });
});

describe("blend: prior-dominated → count-dominated", () => {
  const p = prompt([ans("famous", { manualPopularity: 5 }), ans("obscure", { manualPopularity: 1 })]);
  const pops = new Map([
    ["famous", 1e6],
    ["obscure", 100],
  ]);
  it("follows the prior when nobody has played", () => {
    const prior = priorShares(p, pops);
    const b = blendedShares(p, prior, new Map());
    expect(b.get("famous")!).toBeCloseTo(prior.get("famous")!);
    expect(computeTiers(p, pops, new Map()).get("obscure")).toBe("abyss");
  });
  it("shifts toward observed counts as N grows", () => {
    const prior = priorShares(p, pops);
    const counts = (n: number) => new Map([["obscure", n]]);
    const small = blendedShares(p, prior, counts(15)).get("obscure")!;
    const large = blendedShares(p, prior, counts(15000)).get("obscure")!;
    expect(small).toBeGreaterThan(prior.get("obscure")!);
    expect(large).toBeGreaterThan(small);
    expect(large).toBeGreaterThan(0.95); // ≈ count share once N ≫ K
    expect(computeTiers(p, pops, counts(15000)).get("obscure")).toBe("surface");
    expect(computeTiers(p, pops, counts(15000)).get("famous")).not.toBe("surface");
  });
  it("uses K = 150 pseudo-players", () => {
    const prior = new Map([
      ["famous", 0.5],
      ["obscure", 0.5],
    ]);
    // (150 + 150*0.5) / (150 + 150) = 0.75
    expect(blendedShares(p, prior, new Map([["famous", 150]])).get("famous")).toBeCloseTo(0.75);
  });
});
