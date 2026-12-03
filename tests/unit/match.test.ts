import { describe, expect, it } from "vitest";
import { allowedDistance, buildMatchIndex, damerauLevenshtein, matchAnswer } from "@/lib/match";
import type { TierId } from "@/lib/tiers";
import { ans, prompt } from "./helpers";

const p = prompt([
  ans("labrador-retriever", { name: "Labrador Retriever", aliases: ["lab", "labrador"] }),
  ans("beagle", { name: "Beagle" }),
  ans("boxer", { name: "Boxer" }),
  ans("pug", { name: "Pug" }),
  ans("dalmatian", { name: "Dalmatian" }),
  ans("xoloitzcuintli", { name: "Xoloitzcuintli" }),
  ans("lagotto-romagnolo", { name: "Lagotto Romagnolo", aliases: ["lagotto"], pearl: true }),
  ans("basenji", { name: "Basenji" }),
  ans("bassett", { name: "Basset Hound", aliases: ["basset"] }),
  ans("weimaraner", { name: "Weimaraner" }),
]);
const idx = buildMatchIndex(p);
const tiers = new Map<string, TierId>([
  ["labrador-retriever", "surface"],
  ["beagle", "surface"],
  ["boxer", "shoal"],
  ["pug", "surface"],
  ["dalmatian", "shoal"],
  ["xoloitzcuintli", "abyss"],
  ["lagotto-romagnolo", "pearl"],
  ["basenji", "reef"],
  ["bassett", "reef"],
  ["weimaraner", "reef"],
]);
const pop = new Map([
  ["basenji", 1000],
  ["bassett", 5000],
]);

describe("damerauLevenshtein", () => {
  it("counts edits and adjacent transpositions as 1", () => {
    expect(damerauLevenshtein("beagle", "beagle")).toBe(0);
    expect(damerauLevenshtein("beagle", "baegle")).toBe(1);
    expect(damerauLevenshtein("beagle", "beagel")).toBe(1);
    expect(damerauLevenshtein("kitten", "sitting")).toBe(3);
  });
});

describe("exact matching", () => {
  it("matches canonical names case/diacritic-insensitively", () => {
    expect(matchAnswer(idx, "  BEAGLE ", tiers, pop)).toEqual({ kind: "exact", answerId: "beagle" });
  });
  it("matches aliases", () => {
    expect(matchAnswer(idx, "lab", tiers, pop)).toEqual({ kind: "exact", answerId: "labrador-retriever" });
    expect(matchAnswer(idx, "Lagotto", tiers, pop)).toEqual({ kind: "exact", answerId: "lagotto-romagnolo" });
  });
  it("matches plurals and leading articles", () => {
    expect(matchAnswer(idx, "the beagles", tiers, pop)).toEqual({ kind: "exact", answerId: "beagle" });
    expect(matchAnswer(idx, "Boxers", tiers, pop)).toEqual({ kind: "exact", answerId: "boxer" });
    expect(matchAnswer(idx, "Labrador Retrievers", tiers, pop)).toEqual({ kind: "exact", answerId: "labrador-retriever" });
  });
  it("rejects blanks and unknowns", () => {
    expect(matchAnswer(idx, "   ", tiers, pop).kind).toBe("none");
    expect(matchAnswer(idx, "cat", tiers, pop).kind).toBe("none");
  });
});

describe("fuzzy matching rules", () => {
  it("allows distance 1 for candidates of length 5-8", () => {
    expect(matchAnswer(idx, "beagel", tiers, pop)).toMatchObject({ kind: "fuzzy", answerId: "beagle" });
    expect(matchAnswer(idx, "beegel", tiers, pop).kind).toBe("none"); // distance 2
  });
  it("allows distance 2 for candidates of length >= 9", () => {
    expect(matchAnswer(idx, "dalmation", tiers, pop)).toMatchObject({ kind: "fuzzy", answerId: "dalmatian" });
    expect(matchAnswer(idx, "wiemeraner", tiers, pop)).toMatchObject({ kind: "fuzzy", answerId: "weimaraner" });
  });
  it("requires the first character to match", () => {
    expect(matchAnswer(idx, "veagle", tiers, pop).kind).toBe("none");
  });
  it("never fuzzes inputs shorter than 5 characters", () => {
    expect(matchAnswer(idx, "boxr", tiers, pop).kind).toBe("none");
    expect(matchAnswer(idx, "pugg", tiers, pop).kind).toBe("none");
  });
  it("never fuzzes onto candidates shorter than 5", () => {
    expect(allowedDistance(3, "surface")).toBe(0);
    expect(matchAnswer(idx, "puggg", tiers, pop).kind).toBe("none"); // "pug" is too short to fuzz onto
    expect(matchAnswer(idx, "boxxer", tiers, pop)).toMatchObject({ kind: "fuzzy", answerId: "boxer" }); // 5 letters: ok
  });
  it("is stricter for abyss and pearl answers (max distance 1)", () => {
    expect(allowedDistance(14, "abyss")).toBe(1);
    expect(allowedDistance(17, "pearl")).toBe(1);
    expect(allowedDistance(14, "reef")).toBe(2);
    expect(matchAnswer(idx, "xoloitzcuintly", tiers, pop)).toMatchObject({ kind: "fuzzy", answerId: "xoloitzcuintli" });
    expect(matchAnswer(idx, "xolotzcuintly", tiers, pop).kind).toBe("none"); // distance 2 on abyss
    expect(matchAnswer(idx, "lagoto romagnolo", tiers, pop)).toMatchObject({ kind: "fuzzy", answerId: "lagotto-romagnolo" });
    expect(matchAnswer(idx, "lagoto romagnola", tiers, pop).kind).toBe("none");
  });
  it("breaks ties by popularity", () => {
    const tie = prompt([ans("aaaaa1", { name: "Hello" }), ans("aaaaa2", { name: "Hallo" })]);
    const tIdx = buildMatchIndex(tie);
    const t = new Map<string, TierId>([
      ["aaaaa1", "reef"],
      ["aaaaa2", "reef"],
    ]);
    expect(matchAnswer(tIdx, "hxllo", t, new Map([["aaaaa1", 10], ["aaaaa2", 99]]))).toMatchObject({ answerId: "aaaaa2" });
    expect(matchAnswer(tIdx, "hxllo", t, new Map([["aaaaa1", 99], ["aaaaa2", 10]]))).toMatchObject({ answerId: "aaaaa1" });
  });
  it("blocks the random-name exploit", () => {
    for (const junk of ["james", "sonos", "bonos", "jessica", "michael"]) {
      expect(matchAnswer(idx, junk, tiers, pop).kind).toBe("none");
    }
  });
});
