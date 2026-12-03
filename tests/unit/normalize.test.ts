import { describe, expect, it } from "vitest";
import { normalizeBase, normalizeForms, singularForms } from "@/lib/normalize";

describe("normalizeBase", () => {
  it("strips diacritics and lowercases", () => {
    expect(normalizeBase("Crème Brûlée")).toBe("creme brulee");
    expect(normalizeBase("São Tomé and Príncipe")).toBe("sao tome and principe");
  });
  it("replaces & with and", () => {
    expect(normalizeBase("Bosnia & Herzegovina")).toBe("bosnia and herzegovina");
    expect(normalizeBase("R&B")).toBe("r and b");
  });
  it("removes punctuation and collapses whitespace", () => {
    expect(normalizeBase("  Côte d'Ivoire!! ")).toBe("cote divoire");
    expect(normalizeBase("Guinea-Bissau")).toBe("guineabissau");
    expect(normalizeBase("Washington,   D.C.")).toBe("washington dc");
  });
  it("strips leading articles", () => {
    expect(normalizeBase("The Gambia")).toBe("gambia");
    expect(normalizeBase("a Hammer")).toBe("hammer");
    expect(normalizeBase("An Apple")).toBe("apple");
    expect(normalizeBase("Theremin")).toBe("theremin"); // only whole-word articles
  });
  it("keeps C, C++ and C# distinct", () => {
    expect(normalizeBase("C")).toBe("c");
    expect(normalizeBase("C++")).toBe("c plus plus");
    expect(normalizeBase("C#")).toBe("c sharp");
  });
  it("returns empty for junk", () => {
    expect(normalizeBase("  ?!  ")).toBe("");
  });
});

describe("singular forms", () => {
  it("strips trailing s / es from words longer than 3 letters", () => {
    expect(singularForms("horses")).toEqual(["horse", "hors"]);
    expect(singularForms("boxes")).toEqual(["boxe", "box"]);
    expect(singularForms("golden retrievers")).toEqual(["golden retriever"]);
  });
  it("leaves short words alone", () => {
    expect(singularForms("bus")).toEqual([]);
    expect(singularForms("gas")).toEqual([]);
  });
  it("normalizeForms includes the base form first", () => {
    expect(normalizeForms("The Beagles")[0]).toBe("beagles");
    expect(normalizeForms("The Beagles")).toContain("beagle");
  });
});
